import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Edit3,
  Plus,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { MEMBERS_PER_BATCH } from '../config/chitFinancialConfig';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import {
  createAndActivateBatch,
  subscribeSchemes,
} from '../services/firestore.service';
import type { ChitScheme } from '../types/chit';
import {
  formatINR,
  formatPhoneDisplay,
  getBatchCodeGuide,
  isValidIndianMobile,
  normalizeIndianMobile,
} from '../utils/format';
import { AppShell } from '../components/common/AppShell';
import { ConfirmModal } from '../components/common/ConfirmModal';
import { CustomDatePicker } from '../components/common/CustomDatePicker';
import { ErrorState, LoadingState } from '../components/common/StateViews';

const memberSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters')
    .max(80, 'Full name is too long'),
  mobileNumber: z
    .string()
    .trim()
    .refine(
      (val) => /^\d{10}$/.test(val.replace(/\D/g, '')),
      'Mobile number must be exactly 10 digits'
    )
    .refine(isValidIndianMobile, 'Enter a valid 10-digit Indian mobile number (starts with 6-9)'),
});

const batchFormSchema = z
  .object({
    batchCode: z
      .string()
      .trim()
      .transform((val) => val.toUpperCase())
      .refine((val) => val.length > 0, 'Enter a unique batch code')
      .refine(
        (val) => /^[A-Z]{3}\d{4,6}$/.test(val),
        'Use format MMMYY + scheme code + seq (e.g. JAN26101)'
      ),
    startDate: z.string(),
    members: z
      .array(memberSchema)
      .min(1, 'Add at least 1 member')
      .max(MEMBERS_PER_BATCH, `Maximum ${MEMBERS_PER_BATCH} members are allowed`),
  })
  .superRefine((data, ctx) => {
    if (data.members.length === MEMBERS_PER_BATCH && !data.startDate.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Start date is compulsory once all 10 members are added',
        path: ['startDate'],
      });
    }

    const seenMobiles = new Map<string, number>();
    const seenNames = new Map<string, number>();

    data.members.forEach((m, idx) => {
      const mobile = normalizeIndianMobile(m.mobileNumber);
      if (mobile.length === 10) {
        if (seenMobiles.has(mobile)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Duplicate mobile number (same as Member ${seenMobiles.get(mobile)! + 1})`,
            path: ['members', idx, 'mobileNumber'],
          });
        } else {
          seenMobiles.set(mobile, idx);
        }
      }
      const cleanName = m.fullName.trim().toLowerCase();
      if (cleanName) {
        if (seenNames.has(cleanName)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Duplicate member name (same as Member ${seenNames.get(cleanName)! + 1})`,
            path: ['members', idx, 'fullName'],
          });
        } else {
          seenNames.set(cleanName, idx);
        }
      }
    });
  });

type BatchFormValues = z.infer<typeof batchFormSchema>;

export function CreateBatch() {
  const { schemeId } = useParams<{ schemeId: string }>();
  const navigate = useNavigate();
  const { admin } = useAuth();
  const { showToast } = useToast();

  const [scheme, setScheme] = useState<ChitScheme | null>(null);
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState<'form' | 'review'>('form');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const {
    control,
    register,
    handleSubmit,
    getValues,
    setValue,
    watch,
    formState: { errors },
  } = useForm<BatchFormValues>({
    resolver: zodResolver(batchFormSchema),
    defaultValues: {
      batchCode: '',
      startDate: '',
      members: [{ fullName: '', mobileNumber: '' }],
    },
  });

  const { fields, append, remove } = useFieldArray({ control, name: 'members' });
  const isBatchFull = fields.length === MEMBERS_PER_BATCH;
  const startDateValue = watch('startDate');

  useEffect(() => {
    const unsub = subscribeSchemes((list) => {
      const found = list.find((s) => s.id === schemeId) ?? null;
      setScheme(found);
      setLoading(false);
    });
    return unsub;
  }, [schemeId]);

  const onFormValid = () => {
    setStep('review');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleActivate = async () => {
    if (!scheme || !admin) return;
    const values = getValues();
    const cleanCode = values.batchCode.trim().toUpperCase();
    setSubmitting(true);
    try {
      const { batchId, status } = await createAndActivateBatch({
        scheme,
        batchCode: cleanCode,
        startDate: values.startDate,
        members: values.members,
        adminUid: admin.uid,
        adminEmail: admin.email,
      });
      showToast(
        status === 'Active'
          ? `Batch ${cleanCode} activated with 10 members!`
          : `Batch ${cleanCode} saved as Draft with ${values.members.length} member(s).`
      );
      setConfirmOpen(false);
      navigate(`/schemes/${scheme.id}/batches/${batchId}`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to activate batch.',
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <AppShell title="Create New Batch">
        <LoadingState label="Preparing batch registration..." />
      </AppShell>
    );
  }

  if (!scheme) {
    return (
      <AppShell title="Create New Batch">
        <ErrorState message="Chit scheme not found." />
      </AppShell>
    );
  }

  const values = getValues();
  const codeGuide = getBatchCodeGuide(scheme.chitValue);
  const displayCode = values.batchCode.trim().toUpperCase();

  return (
    <AppShell title={`New Batch — ${scheme.name}`}>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <button
          type="button"
          onClick={() => navigate(`/schemes/${scheme.id}`)}
          className="cf-btn-secondary"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to {scheme.name}
        </button>

        <div className="flex items-center gap-2">
          <span className="px-3 py-1.5 rounded-full bg-[#edf2f7] text-[#435c77] text-[12px] font-bold">
            {step === 'form' ? 'Step 1 of 2: Registration' : 'Step 2 of 2: Review'}
          </span>
        </div>
      </div>

      {step === 'form' ? (
        <form onSubmit={handleSubmit(onFormValid)} className="space-y-5">
          {/* Unique Batch Code & Start Date Card */}
          <div className="cf-card">
            <div className="flex items-center gap-2.5 mb-4">
              <Calendar className="w-5 h-5 text-[#754426]" />
              <div>
                <p className="eyebrow-label">BATCH IDENTITY &amp; SCHEDULE</p>
                <h2 className="section-heading">Enter Unique Batch Code</h2>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="cf-label" htmlFor="batch-code">
                  Unique Batch Code *
                </label>
                <input
                  id="batch-code"
                  type="text"
                  maxLength={10}
                  autoCapitalize="characters"
                  placeholder={`e.g. ${codeGuide.exampleCode}`}
                  className="cf-input uppercase font-bold tracking-wide"
                  {...register('batchCode', {
                    onChange: (e) => {
                      const clean = String(e.target.value)
                        .toUpperCase()
                        .replace(/[^A-Z0-9]/g, '')
                        .slice(0, 10);
                      setValue('batchCode', clean, {
                        shouldValidate: Boolean(errors.batchCode),
                      });
                    },
                  })}
                />
                <p className="text-[11px] text-[#71839a] mt-1.5 leading-relaxed">
                  Format: <strong>{codeGuide.exampleMonth}</strong> (month) +{' '}
                  <strong>26</strong> (year) +{' '}
                  <strong>{codeGuide.schemeCode}</strong> ({codeGuide.shortLabel}) +{' '}
                  <strong>01</strong> (sequence number) — e.g.{' '}
                  <strong className="text-[#17395d]">{codeGuide.exampleCode}</strong>.
                  Must be unique within this scheme.
                </p>
                {errors.batchCode && (
                  <p className="text-[12px] font-semibold text-[#a43c36] mt-1">
                    {errors.batchCode.message}
                  </p>
                )}
              </div>

              <div>
                <label className="cf-label" htmlFor="batch-start-date">
                  Start Date {isBatchFull ? '*' : '(Optional until 10 members)'}
                </label>
                <CustomDatePicker
                  id="batch-start-date"
                  value={startDateValue}
                  placeholder="Select start date"
                  onChange={(val) =>
                    setValue('startDate', val, {
                      shouldValidate: isBatchFull || Boolean(errors.startDate),
                    })
                  }
                />
                {!isBatchFull && (
                  <p className="text-[11px] text-[#71839a] mt-1.5 leading-relaxed">
                    Optional while registering fewer than 10 members. Becomes
                    compulsory once 10 members are reached.
                  </p>
                )}
                {errors.startDate && (
                  <p className="text-[12px] font-semibold text-[#a43c36] mt-1">
                    {errors.startDate.message}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Dynamic Member Registration Forms (1 to 10) */}
          <div className="cf-card">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2.5">
                <Users className="w-5 h-5 text-[#754426]" />
                <div>
                  <p className="eyebrow-label">
                    {fields.length} / {MEMBERS_PER_BATCH} MEMBERS ADDED
                  </p>
                  <h2 className="section-heading">Register Batch Members</h2>
                </div>
              </div>
              <button
                type="button"
                disabled={isBatchFull}
                onClick={() => append({ fullName: '', mobileNumber: '' })}
                className="cf-btn-secondary !min-h-[40px]"
              >
                <Plus className="w-4 h-4" />
                <span>Add Member ({fields.length}/{MEMBERS_PER_BATCH})</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {fields.map((field, index) => {
                const nameErr = errors.members?.[index]?.fullName?.message;
                const mobileErr = errors.members?.[index]?.mobileNumber?.message;
                return (
                  <div
                    key={field.id}
                    className="p-4 rounded-xl bg-[#f4f7fb] border border-[#e5ebf2]"
                  >
                    <div className="flex items-center justify-between mb-3">
                      <p className="text-[12px] font-extrabold text-[#754426]">
                        MEMBER #{index + 1}
                      </p>
                      {fields.length > 1 && (
                        <button
                          type="button"
                          onClick={() => remove(index)}
                          className="p-1.5 rounded-lg text-[#a43c36] hover:bg-[#fff0ef] transition-colors cursor-pointer"
                          aria-label={`Remove member ${index + 1}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    <div className="space-y-3">
                      <div>
                        <label
                          className="cf-label"
                          htmlFor={`member-name-${index}`}
                        >
                          Full Name *
                        </label>
                        <input
                          id={`member-name-${index}`}
                          type="text"
                          placeholder={`Member ${index + 1} full name`}
                          className="cf-input"
                          {...register(`members.${index}.fullName`)}
                        />
                        {nameErr && (
                          <p className="text-[12px] font-semibold text-[#a43c36] mt-1">
                            {nameErr}
                          </p>
                        )}
                      </div>
                      <div>
                        <label
                          className="cf-label"
                          htmlFor={`member-mobile-${index}`}
                        >
                          Mobile Number *
                        </label>
                        <input
                          id={`member-mobile-${index}`}
                          type="tel"
                          inputMode="numeric"
                          maxLength={10}
                          placeholder="10-digit mobile (e.g. 9876543210)"
                          className="cf-input"
                          {...register(`members.${index}.mobileNumber`, {
                            onChange: (e) => {
                              const digitsOnly = String(e.target.value)
                                .replace(/\D/g, '')
                                .slice(0, 10);
                              setValue(`members.${index}.mobileNumber`, digitsOnly, {
                                shouldValidate: Boolean(mobileErr),
                              });
                            },
                          })}
                        />
                        {mobileErr && (
                          <p className="text-[12px] font-semibold text-[#a43c36] mt-1">
                            {mobileErr}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {!isBatchFull && (
                <button
                  type="button"
                  onClick={() => append({ fullName: '', mobileNumber: '' })}
                  className="p-6 rounded-xl border-2 border-dashed border-[#c7d5e5] bg-[#fbfdff] hover:border-[#754426] hover:bg-[#f5e9df]/30 flex flex-col items-center justify-center gap-2 text-[#435c77] hover:text-[#754426] transition-all min-h-[168px] cursor-pointer"
                >
                  <div className="w-11 h-11 rounded-full bg-[#f5e9df] text-[#754426] flex items-center justify-center">
                    <Plus className="w-6 h-6" />
                  </div>
                  <span className="text-[14px] font-extrabold">Add Another Member</span>
                  <span className="text-[12px] font-medium text-[#71839a]">
                    {MEMBERS_PER_BATCH - fields.length} slot(s) remaining
                  </span>
                </button>
              )}
            </div>
          </div>

          <div className="flex justify-end">
            <button type="submit" className="cf-btn-primary w-full sm:w-auto min-w-[220px]">
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {isBatchFull
                  ? 'Review 10 Members & Activate'
                  : `Review & Save Draft (${fields.length} Member${fields.length === 1 ? '' : 's'})`}
              </span>
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-5">
          <div className="cf-card">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-4 border-b border-[#e5ebf2]">
              <div>
                <p className="eyebrow-label">PRE-ACTIVATION REVIEW</p>
                <h2 className="section-heading mt-0.5">
                  {scheme.name} — {displayCode}
                </h2>
                <p className="text-[13px] text-[#71839a] mt-1">
                  Start Date:{' '}
                  <strong className="text-[#17395d]">
                    {values.startDate || 'Not set (Draft)'}
                  </strong>{' '}
                  • Chit Value:{' '}
                  <strong className="text-[#17395d]">{formatINR(scheme.chitValue)}</strong>{' '}
                  • {values.members.length} / {MEMBERS_PER_BATCH} Members
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStep('form')}
                className="cf-btn-secondary"
              >
                <Edit3 className="w-4 h-4" />
                Edit Members / Date
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {values.members.map((m, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-3.5 rounded-xl bg-[#f4f7fb] border border-[#e5ebf2]"
                >
                  <div>
                    <p className="text-[11px] font-bold text-[#754426]">
                      SLOT #{idx + 1}
                    </p>
                    <p className="text-[14px] font-extrabold text-[#17395d]">
                      {m.fullName}
                    </p>
                  </div>
                  <span className="text-[13px] font-bold text-[#435c77]">
                    {formatPhoneDisplay(m.mobileNumber)}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-6 pt-4 border-t border-[#e5ebf2] flex flex-col sm:flex-row justify-end gap-3">
              <button
                type="button"
                onClick={() => setStep('form')}
                className="cf-btn-secondary"
              >
                Back to Edit
              </button>
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                className="cf-btn-primary"
              >
                <ShieldCheck className="w-4 h-4" />
                {isBatchFull
                  ? `Activate ${displayCode}`
                  : `Save Draft ${displayCode}`}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={confirmOpen}
        title={
          isBatchFull
            ? `Activate ${displayCode}?`
            : `Save Draft ${displayCode}?`
        }
        subtitle={`${scheme.name} • Start Date: ${values.startDate || 'Not set yet'}`}
        confirmLabel={isBatchFull ? 'Confirm & Activate' : 'Confirm & Save Draft'}
        loading={submitting}
        onConfirm={handleActivate}
        onCancel={() => !submitting && setConfirmOpen(false)}
      >
        <p className="text-[13px] text-[#435c77] leading-relaxed">
          {isBatchFull ? (
            <>
              Activating this batch will save all 10 members, initialize 10
              independent monthly payment periods per member, and set the batch
              status to <strong className="text-[#24734d]">Active</strong>.
            </>
          ) : (
            <>
              Saving this batch will register{' '}
              <strong>{values.members.length} member(s)</strong> and save the
              batch with status{' '}
              <strong className="text-[#986b17]">Draft</strong> until all 10
              members and a start date are added.
            </>
          )}
        </p>
      </ConfirmModal>
    </AppShell>
  );
}


import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  Ban,
  CheckCircle2,
  Clock,
  Edit3,
  HandCoins,
  Phone,
  Sliders,
} from 'lucide-react';
import { getMonthFinancialRow } from '../config/chitFinancialConfig';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import {
  subscribeBatch,
  subscribeMember,
  subscribeMemberDistributionRequests,
  subscribeMemberDistributions,
  subscribeMemberPayments,
  updateMemberInfo,
} from '../services/firestore.service';
import {
  correctMemberPayment,
  recordMemberPayment,
} from '../services/payment.service';
import {
  cancelChitPaymentRequest,
  markChitDone,
  requestChitPayment,
} from '../services/distribution.service';
import type {
  ChitBatch,
  ChitMember,
  DistributionRecord,
  DistributionRequestRecord,
  PaymentRecord,
} from '../types/chit';
import {
  formatINR,
  formatISTDateTime,
  formatPhoneDisplay,
  getBatchLabel,
  getTelHref,
  isValidIndianMobile,
} from '../utils/format';
import { AppShell } from '../components/common/AppShell';
import { ConfirmModal } from '../components/common/ConfirmModal';
import { ErrorState, LoadingState } from '../components/common/StateViews';
import {
  StatusBadge,
  getDistributionTone,
  getPaymentTone,
} from '../components/common/StatusBadge';

export function MemberDetails() {
  const { schemeId = '', batchId = '', memberId = '' } = useParams<{
    schemeId: string;
    batchId: string;
    memberId: string;
  }>();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const basePath = location.pathname.startsWith('/completed')
    ? '/completed'
    : '/schemes';
  const navigate = useNavigate();
  const { admin } = useAuth();
  const { showToast } = useToast();

  const initialMonth = Number(searchParams.get('month')) || 1;
  const [selectedMonth, setSelectedMonth] = useState(
    initialMonth >= 1 && initialMonth <= 10 ? initialMonth : 1
  );

  const [batch, setBatch] = useState<ChitBatch | null>(null);
  const [member, setMember] = useState<ChitMember | null>(null);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [requests, setRequests] = useState<DistributionRequestRecord[]>([]);
  const [distributions, setDistributions] = useState<DistributionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [historyTab, setHistoryTab] = useState<
    'months' | 'payments' | 'requests' | 'distributions'
  >('months');

  // Modals state
  const [busy, setBusy] = useState(false);
  const [markPaidOpen, setMarkPaidOpen] = useState(false);
  const [partialOpen, setPartialOpen] = useState(false);
  const [partialAmount, setPartialAmount] = useState('');
  const [partialRemarks, setPartialRemarks] = useState('');

  const [correctOpen, setCorrectOpen] = useState(false);
  const [correctedTotal, setCorrectedTotal] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');

  const [askOpen, setAskOpen] = useState(false);
  const [askRemarks, setAskRemarks] = useState('');

  const [cancelReqOpen, setCancelReqOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  const [chitDoneOpen, setChitDoneOpen] = useState(false);
  const [distAmount, setDistAmount] = useState('');
  const [distRemarks, setDistRemarks] = useState('');
  const [allowDirectDist, setAllowDirectDist] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editMobile, setEditMobile] = useState('');

  useEffect(() => {
    let batchReady = false;
    let memberReady = false;
    setLoading(true);
    setLoadError(null);

    const checkReady = () => {
      if (batchReady && memberReady) setLoading(false);
    };

    const u1 = subscribeBatch(
      schemeId,
      batchId,
      (b) => {
        setBatch(b);
        batchReady = true;
        checkReady();
      },
      (err) => {
        setLoadError(err.message);
        setLoading(false);
      }
    );
    const u2 = subscribeMember(
      schemeId,
      batchId,
      memberId,
      (m) => {
        setMember(m);
        memberReady = true;
        checkReady();
      },
      (err) => {
        setLoadError(err.message);
        setLoading(false);
      }
    );
    const u3 = subscribeMemberPayments(schemeId, batchId, memberId, setPayments);
    const u4 = subscribeMemberDistributionRequests(
      schemeId,
      batchId,
      memberId,
      setRequests
    );
    const u5 = subscribeMemberDistributions(
      schemeId,
      batchId,
      memberId,
      setDistributions
    );
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
    };
  }, [schemeId, batchId, memberId]);

  const monthRow = useMemo(() => {
    if (!batch) return null;
    return getMonthFinancialRow(batch.financialSchedule, selectedMonth);
  }, [batch, selectedMonth]);

  if (loading) {
    return (
      <AppShell title="Member Profile">
        <LoadingState label="Loading member details..." />
      </AppShell>
    );
  }

  if (loadError || !batch || !member || !monthRow) {
    return (
      <AppShell title="Member Profile">
        <ErrorState message={loadError ?? 'Member or batch record not found.'} />
      </AppShell>
    );
  }

  const isReadOnly = batch.status === 'Completed';
  const mp = member.monthlyPayments?.[selectedMonth] ?? {
    month: selectedMonth,
    expectedAmount: monthRow.collectionPerMember,
    paidAmount: 0,
    outstandingAmount: monthRow.collectionPerMember,
    status: 'Not Paid',
  };

  const handleMarkAsPaid = async () => {
    if (!admin) return;
    setBusy(true);
    try {
      await recordMemberPayment({
        schemeId,
        schemeName: batch.schemeName,
        batchId,
        batchNumber: batch.batchNumber,
        memberId: member.id,
        monthNumber: selectedMonth,
        amount: mp.outstandingAmount,
        adminUid: admin.uid,
        adminEmail: admin.email,
      });
      showToast(
        `Recorded ₹${mp.outstandingAmount.toLocaleString('en-IN')} for ${member.fullName} (Month ${selectedMonth}).`
      );
      setMarkPaidOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Payment failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handlePartialPayment = async () => {
    if (!admin) return;
    const amt = Number(partialAmount);
    if (!Number.isInteger(amt) || amt <= 0 || amt > mp.outstandingAmount) {
      showToast(
        `Enter a whole rupee amount between ₹1 and ₹${mp.outstandingAmount.toLocaleString('en-IN')}.`,
        'error'
      );
      return;
    }
    setBusy(true);
    try {
      await recordMemberPayment({
        schemeId,
        schemeName: batch.schemeName,
        batchId,
        batchNumber: batch.batchNumber,
        memberId: member.id,
        monthNumber: selectedMonth,
        amount: amt,
        remarks: partialRemarks,
        adminUid: admin.uid,
        adminEmail: admin.email,
      });
      showToast(`Partial payment of ${formatINR(amt)} recorded.`);
      setPartialOpen(false);
      setPartialAmount('');
      setPartialRemarks('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Partial payment failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCorrectPayment = async () => {
    if (!admin) return;
    const newTotal = Number(correctedTotal);
    if (!correctionReason.trim()) {
      showToast('Correction reason is required.', 'error');
      return;
    }
    setBusy(true);
    try {
      await correctMemberPayment({
        schemeId,
        schemeName: batch.schemeName,
        batchId,
        batchNumber: batch.batchNumber,
        memberId: member.id,
        monthNumber: selectedMonth,
        newPaidTotal: newTotal,
        reason: correctionReason,
        adminUid: admin.uid,
        adminEmail: admin.email,
      });
      showToast('Payment record corrected with audit log.');
      setCorrectOpen(false);
      setCorrectionReason('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Correction failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAskForPayment = async () => {
    if (!admin) return;
    setBusy(true);
    try {
      await requestChitPayment({
        schemeId,
        schemeName: batch.schemeName,
        batchId,
        batchNumber: batch.batchNumber,
        memberId: member.id,
        monthNumber: selectedMonth,
        remarks: askRemarks,
        adminUid: admin.uid,
        adminEmail: admin.email,
      });
      showToast(`Marked Asked for Payment in Month ${selectedMonth}.`);
      setAskOpen(false);
      setAskRemarks('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Request failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCancelRequest = async () => {
    if (!admin) return;
    if (!cancelReason.trim()) {
      showToast('Cancellation reason is required.', 'error');
      return;
    }
    setBusy(true);
    try {
      await cancelChitPaymentRequest({
        schemeId,
        schemeName: batch.schemeName,
        batchId,
        batchNumber: batch.batchNumber,
        memberId: member.id,
        reason: cancelReason,
        adminUid: admin.uid,
        adminEmail: admin.email,
      });
      showToast('Payment request cancelled and preserved in history.');
      setCancelReqOpen(false);
      setCancelReason('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cancellation failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleChitDone = async () => {
    if (!admin) return;
    const amt = Number(distAmount);
    if (!Number.isInteger(amt) || amt <= 0) {
      showToast('Enter a valid integer distribution amount.', 'error');
      return;
    }
    setBusy(true);
    try {
      await markChitDone({
        schemeId,
        schemeName: batch.schemeName,
        batchId,
        batchNumber: batch.batchNumber,
        memberId: member.id,
        distributionMonth: selectedMonth,
        referenceAmount: monthRow.amountReceived,
        actualAmount: amt,
        allowDirectWithoutRequest: allowDirectDist,
        remarks: distRemarks,
        adminUid: admin.uid,
        adminEmail: admin.email,
      });
      showToast(`Chit Done recorded for ${member.fullName} (${formatINR(amt)}).`);
      setChitDoneOpen(false);
      setDistRemarks('');
      setAllowDirectDist(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Distribution failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateMember = async () => {
    if (!admin) return;
    if (editName.trim().length < 2 || !isValidIndianMobile(editMobile)) {
      showToast('Enter a valid name and 10-digit Indian mobile number.', 'error');
      return;
    }
    setBusy(true);
    try {
      await updateMemberInfo({
        schemeId,
        schemeName: batch.schemeName,
        batchId,
        batchNumber: batch.batchNumber,
        memberId: member.id,
        fullName: editName,
        mobileNumber: editMobile,
        previousName: member.fullName,
        previousMobile: member.mobileNumber,
        adminUid: admin.uid,
        adminEmail: admin.email,
      });
      showToast('Member profile updated.');
      setEditOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell title={member.fullName}>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <button
          type="button"
          onClick={() => navigate(`${basePath}/${schemeId}/batches/${batchId}`)}
          className="cf-btn-secondary"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to {getBatchLabel(batch)}
        </button>

        {!isReadOnly && (
          <button
            type="button"
            onClick={() => {
              setEditName(member.fullName);
              setEditMobile(member.mobileNumber);
              setEditOpen(true);
            }}
            className="cf-btn-secondary"
          >
            <Edit3 className="w-4 h-4" />
            Edit Member
          </button>
        )}
      </div>

      {/* Personal Details */}
      <section className="cf-card mb-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="eyebrow-label">PERSONAL DETAILS • SLOT #{member.slotNumber}</p>
            <h2 className="text-[22px] font-extrabold text-[#17395d] mt-1">
              {member.fullName}
            </h2>
            <a
              href={getTelHref(member.mobileNumber)}
              className="inline-flex items-center gap-2 mt-2 px-3.5 py-2 rounded-xl bg-[#edf4fb] text-[#24588e] font-bold text-[14px] min-h-[44px]"
            >
              <Phone className="w-4 h-4" />
              <span>{formatPhoneDisplay(member.mobileNumber)}</span>
            </a>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-[12px] w-full sm:w-auto">
            <InfoCell label="Scheme" value={batch.schemeName} />
            <InfoCell label="Batch" value={getBatchLabel(batch)} />
            <InfoCell
              label="Registered"
              value={formatISTDateTime(
                member.registrationDate ?? member.registrationDateMs
              )}
            />
          </div>
        </div>
      </section>

      {/* Month Selector */}
      <section className="cf-card mb-5">
        <p className="eyebrow-label mb-2.5">SELECT INSTALLMENT MONTH</p>
        <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
          {Array.from({ length: 10 }, (_, idx) => idx + 1).map((m) => {
            const active = m === selectedMonth;
            const st = member.monthlyPayments?.[m]?.status;
            return (
              <button
                key={m}
                type="button"
                onClick={() => setSelectedMonth(m)}
                className={`min-h-[44px] rounded-xl text-[13px] font-extrabold flex flex-col items-center justify-center transition-all cursor-pointer ${
                  active
                    ? 'text-white shadow-sm'
                    : st === 'Paid'
                      ? 'bg-[#edf7f2] text-[#276847]'
                      : st === 'Partially Paid'
                        ? 'bg-[#fef3c7] text-[#92400e]'
                        : 'bg-[#f4f7fb] text-[#435c77]'
                }`}
                style={
                  active
                    ? { background: 'linear-gradient(110deg, #5b3019, #a66b42)' }
                    : undefined
                }
              >
                <span>M{m}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Payment & Distribution Action Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-6">
        {/* Monthly Payment Panel */}
        <section className="cf-card flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <p className="eyebrow-label">PAYMENT DETAILS</p>
                <h3 className="section-heading mt-0.5">Month {selectedMonth} Installment</h3>
              </div>
              <StatusBadge tone={getPaymentTone(mp.status)}>{mp.status}</StatusBadge>
            </div>

            <div className="grid grid-cols-2 gap-3 mb-4">
              <InfoCell label="Expected" value={formatINR(mp.expectedAmount)} />
              <InfoCell label="Paid" value={formatINR(mp.paidAmount)} />
              <InfoCell label="Outstanding" value={formatINR(mp.outstandingAmount)} />
              <InfoCell
                label="Last Payment"
                value={formatISTDateTime(mp.lastPaymentAt ?? mp.lastPaymentAtMs)}
              />
            </div>
          </div>

          {!isReadOnly && (
            <div className="flex flex-col sm:flex-row flex-wrap gap-2.5 pt-3 border-t border-[#e5ebf2]">
              <button
                type="button"
                disabled={mp.status === 'Paid' || busy}
                onClick={() => setMarkPaidOpen(true)}
                className="cf-btn-primary flex-1"
              >
                <CheckCircle2 className="w-4 h-4" />
                Mark as Paid
              </button>
              <button
                type="button"
                disabled={mp.status === 'Paid' || busy}
                onClick={() => {
                  setPartialAmount('');
                  setPartialOpen(true);
                }}
                className="cf-btn-secondary flex-1"
              >
                <HandCoins className="w-4 h-4" />
                Partial Payment
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setCorrectedTotal(String(mp.paidAmount));
                  setCorrectOpen(true);
                }}
                className="cf-btn-secondary"
              >
                <Sliders className="w-4 h-4" />
                Correct
              </button>
            </div>
          )}
        </section>

        {/* Distribution Panel */}
        <section className="cf-card flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <p className="eyebrow-label">DISTRIBUTION DETAILS</p>
                <h3 className="section-heading mt-0.5">Chit Payout Status</h3>
              </div>
              <StatusBadge tone={getDistributionTone(member.distributionStatus)}>
                {member.distributionStatus}
              </StatusBadge>
            </div>

            {member.distributionStatus === 'Asked for Payment' && (
              <div className="mb-4 p-3 rounded-xl bg-[#f2ecfb] text-[#62429a] text-[13px] font-bold">
                ASKED FOR PAYMENT — Requested in Month {member.requestedMonth}
              </div>
            )}

            {member.distributionStatus === 'Chit Done' && (
              <div className="mb-4 p-3 rounded-xl bg-[#edf7f2] text-[#276847] text-[13px] font-bold">
                CHIT DONE —{' '}
                {member.requestedMonth
                  ? `Asked in Month ${member.requestedMonth}. `
                  : 'Direct Distribution. '}
                Given in Month {member.distributionMonth} (
                {formatINR(member.actualDistributionAmount)}).
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 mb-4">
              <InfoCell
                label="Requested Month"
                value={
                  member.requestedMonth ? `Month ${member.requestedMonth}` : '—'
                }
              />
              <InfoCell
                label="Request Timestamp"
                value={formatISTDateTime(
                  member.requestTimestamp ?? member.requestTimestampMs
                )}
              />
              <InfoCell
                label="Distribution Month"
                value={
                  member.distributionMonth
                    ? `Month ${member.distributionMonth}`
                    : '—'
                }
              />
              <InfoCell
                label="Actual Distributed"
                value={
                  member.actualDistributionAmount
                    ? formatINR(member.actualDistributionAmount)
                    : '—'
                }
              />
            </div>
          </div>

          {!isReadOnly && (
            <div className="flex flex-col sm:flex-row flex-wrap gap-2.5 pt-3 border-t border-[#e5ebf2]">
              {member.distributionStatus !== 'Asked for Payment' &&
                member.distributionStatus !== 'Chit Done' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setAskOpen(true)}
                    className="cf-btn-secondary flex-1"
                  >
                    <HandCoins className="w-4 h-4 text-[#62429a]" />
                    Asked for Payment
                  </button>
                )}

              {member.distributionStatus === 'Asked for Payment' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setCancelReqOpen(true)}
                  className="cf-btn-secondary flex-1"
                >
                  <Ban className="w-4 h-4 text-[#a43c36]" />
                  Cancel Request
                </button>
              )}

              {member.distributionStatus !== 'Chit Done' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setDistAmount(String(monthRow.amountReceived));
                    setAllowDirectDist(false);
                    setChitDoneOpen(true);
                  }}
                  className="cf-btn-primary flex-1"
                >
                  <Award className="w-4 h-4" />
                  Chit Done
                </button>
              )}
            </div>
          )}
        </section>
      </div>

      {/* History Tabs */}
      <section className="cf-card">
        <div className="flex flex-wrap gap-2 mb-4 pb-3 border-b border-[#e5ebf2]">
          {(
            [
              ['months', '10-Month Schedule'],
              ['payments', `Payment Txns (${payments.length})`],
              ['requests', `Requests (${requests.length})`],
              ['distributions', `Distributions (${distributions.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setHistoryTab(key)}
              className={`min-h-[40px] px-3.5 rounded-xl text-[12px] font-bold transition-colors cursor-pointer ${
                historyTab === key
                  ? 'bg-[#edf4fb] text-[#24588e]'
                  : 'bg-[#f4f7fb] text-[#435c77] hover:bg-[#edf2f7]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {historyTab === 'months' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            {Array.from({ length: 10 }, (_, idx) => idx + 1).map((m) => {
              const row = member.monthlyPayments?.[m];
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => setSelectedMonth(m)}
                  className={`text-left p-3 rounded-xl border transition-colors ${
                    m === selectedMonth
                      ? 'border-[#754426] bg-[#f5e9df]/40'
                      : 'border-[#e5ebf2] bg-[#f4f7fb]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[12px] font-extrabold text-[#17395d]">
                      Month {m}
                    </span>
                    <StatusBadge tone={getPaymentTone(row?.status ?? 'Not Paid')}>
                      {row?.status ?? 'Not Paid'}
                    </StatusBadge>
                  </div>
                  <p className="text-[12px] text-[#71839a]">
                    Paid: <strong className="text-[#17395d]">{formatINR(row?.paidAmount ?? 0)}</strong> /{' '}
                    {formatINR(row?.expectedAmount ?? 0)}
                  </p>
                </button>
              );
            })}
          </div>
        )}

        {historyTab === 'payments' && (
          <div className="space-y-2.5">
            {payments.length === 0 ? (
              <p className="text-[13px] text-[#71839a] py-6 text-center">
                No payment transactions recorded yet.
              </p>
            ) : (
              payments.map((p) => (
                <div
                  key={p.id}
                  className="p-3.5 rounded-xl bg-[#f4f7fb] border border-[#e5ebf2] flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-[13px] font-extrabold text-[#17395d]">
                      Month {p.monthNumber} • {p.kind} ({formatINR(p.amount)})
                    </p>
                    <p className="text-[12px] text-[#435c77]">{p.remarks}</p>
                    <p className="text-[11px] text-[#71839a] mt-1 inline-flex items-center gap-1 flex-wrap">
                      <Clock className="w-3.5 h-3.5" />
                      <span>
                        {formatISTDateTime(p.createdAt ?? p.createdAtMs)}
                      </span>
                      <span>• Expected: {formatINR(p.expectedAmount)}</span>
                    </p>
                  </div>
                  <span className="text-[13px] font-extrabold text-[#276847]">
                    Total Paid: {formatINR(p.newPaidTotal)}
                  </span>
                </div>
              ))
            )}
          </div>
        )}

        {historyTab === 'requests' && (
          <div className="space-y-2.5">
            {requests.length === 0 ? (
              <p className="text-[13px] text-[#71839a] py-6 text-center">
                No distribution requests recorded.
              </p>
            ) : (
              requests.map((r) => (
                <div
                  key={r.id}
                  className="p-3.5 rounded-xl bg-[#f4f7fb] border border-[#e5ebf2] flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-[13px] font-extrabold text-[#17395d]">
                      Requested in Month {r.requestedMonth}
                    </p>
                    <p className="text-[12px] text-[#435c77]">{r.remarks}</p>
                    {r.cancelReason && (
                      <p className="text-[12px] text-[#a43c36] mt-0.5">
                        Cancel Reason: {r.cancelReason}
                      </p>
                    )}
                    <p className="text-[11px] text-[#71839a] mt-1 inline-flex items-center gap-1 flex-wrap">
                      <Clock className="w-3.5 h-3.5" />
                      <span>
                        Requested: {formatISTDateTime(r.requestedAt ?? r.requestedAtMs)}
                      </span>
                      {(r.cancelledAt || r.cancelledAtMs) && (
                        <span>
                          • Cancelled:{' '}
                          {formatISTDateTime(r.cancelledAt ?? r.cancelledAtMs)}
                        </span>
                      )}
                    </p>
                  </div>
                  <StatusBadge
                    tone={
                      r.status === 'Fulfilled'
                        ? 'success'
                        : r.status === 'Cancelled'
                          ? 'error'
                          : 'asked'
                    }
                  >
                    {r.status}
                  </StatusBadge>
                </div>
              ))
            )}
          </div>
        )}

        {historyTab === 'distributions' && (
          <div className="space-y-2.5">
            {distributions.length === 0 ? (
              <p className="text-[13px] text-[#71839a] py-6 text-center">
                No chit distributions recorded yet.
              </p>
            ) : (
              distributions.map((d) => (
                <div
                  key={d.id}
                  className="p-3.5 rounded-xl bg-[#edf7f2] border border-[#b7e2cc] flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-[13px] font-extrabold text-[#276847]">
                      Distributed {formatINR(d.actualAmount)} in Month{' '}
                      {d.distributionMonth}
                    </p>
                    <p className="text-[12px] text-[#435c77]">
                      {d.requestedMonth
                        ? `Originally asked in Month ${d.requestedMonth} • `
                        : 'Direct distribution • '}
                      Reference: {formatINR(d.referenceAmount)}
                    </p>
                    <p className="text-[12px] text-[#435c77]">{d.remarks}</p>
                    <p className="text-[11px] text-[#71839a] mt-1 inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      <span>
                        {formatISTDateTime(d.distributedAt ?? d.distributedAtMs)}
                      </span>
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </section>

      {/* Mark as Paid Confirmation Modal */}
      <ConfirmModal
        open={markPaidOpen}
        title="CONFIRM PAYMENT"
        confirmLabel="Confirm Payment"
        loading={busy}
        onConfirm={handleMarkAsPaid}
        onCancel={() => !busy && setMarkPaidOpen(false)}
      >
        <div className="rounded-xl bg-[#f4f7fb] p-4 space-y-1.5 text-[13px]">
          <p>
            Member: <strong className="text-[#17395d]">{member.fullName}</strong>
          </p>
          <p>
            Month: <strong className="text-[#17395d]">{selectedMonth}</strong>
          </p>
          <p>
            Amount to Record:{' '}
            <strong className="text-[#276847]">
              {formatINR(mp.outstandingAmount)}
            </strong>
          </p>
          <p className="text-[#71839a] pt-1">
            Are you sure you want to record this payment?
          </p>
        </div>
      </ConfirmModal>

      {/* Partial Payment Modal */}
      <ConfirmModal
        open={partialOpen}
        title="Record Partial Payment"
        subtitle={`Month ${selectedMonth} • Outstanding: ${formatINR(mp.outstandingAmount)}`}
        confirmLabel="Save Partial Payment"
        loading={busy}
        onConfirm={handlePartialPayment}
        onCancel={() => !busy && setPartialOpen(false)}
      >
        <div className="space-y-3">
          <div>
            <label className="cf-label" htmlFor="partial-amt">
              Amount Received (₹) *
            </label>
            <input
              id="partial-amt"
              type="number"
              min={1}
              max={mp.outstandingAmount}
              step={1}
              className="cf-input"
              placeholder={`Max ${mp.outstandingAmount}`}
              value={partialAmount}
              onChange={(e) => setPartialAmount(e.target.value)}
            />
          </div>
          <div>
            <label className="cf-label" htmlFor="partial-rem">
              Remarks (Optional)
            </label>
            <input
              id="partial-rem"
              type="text"
              className="cf-input"
              placeholder="e.g. UPI partial transfer"
              value={partialRemarks}
              onChange={(e) => setPartialRemarks(e.target.value)}
            />
          </div>
        </div>
      </ConfirmModal>

      {/* Payment Correction Modal */}
      <ConfirmModal
        open={correctOpen}
        title="Correct Payment Record"
        subtitle="Original transactions are preserved; an audit correction entry will be added."
        confirmLabel="Apply Correction"
        loading={busy}
        onConfirm={handleCorrectPayment}
        onCancel={() => !busy && setCorrectOpen(false)}
      >
        <div className="space-y-3">
          <div>
            <label className="cf-label" htmlFor="corr-total">
              Corrected Paid Total for Month {selectedMonth} (0 to{' '}
              {mp.expectedAmount}) *
            </label>
            <input
              id="corr-total"
              type="number"
              min={0}
              max={mp.expectedAmount}
              step={1}
              className="cf-input"
              value={correctedTotal}
              onChange={(e) => setCorrectedTotal(e.target.value)}
            />
          </div>
          <div>
            <label className="cf-label" htmlFor="corr-reason">
              Audit Reason (Required) *
            </label>
            <textarea
              id="corr-reason"
              rows={2}
              className="cf-input !h-auto"
              placeholder="Explain why this payment is being corrected..."
              value={correctionReason}
              onChange={(e) => setCorrectionReason(e.target.value)}
            />
          </div>
        </div>
      </ConfirmModal>

      {/* Asked for Payment Modal */}
      <ConfirmModal
        open={askOpen}
        title="Mark Asked for Payment?"
        subtitle={`${member.fullName} • Month ${selectedMonth}`}
        confirmLabel="Confirm Request"
        loading={busy}
        onConfirm={handleAskForPayment}
        onCancel={() => !busy && setAskOpen(false)}
      >
        <div className="space-y-3">
          <p className="text-[13px] text-[#435c77]">
            This records that <strong>{member.fullName}</strong> requested their
            chit payout in <strong>Month {selectedMonth}</strong>.
          </p>
          <div>
            <label className="cf-label" htmlFor="ask-rem">
              Notes (Optional)
            </label>
            <input
              id="ask-rem"
              type="text"
              className="cf-input"
              placeholder="e.g. Requested during monthly call"
              value={askRemarks}
              onChange={(e) => setAskRemarks(e.target.value)}
            />
          </div>
        </div>
      </ConfirmModal>

      {/* Cancel Request Modal */}
      <ConfirmModal
        open={cancelReqOpen}
        title="Cancel Payment Request?"
        subtitle="Cancelled requests remain preserved in audit and request history."
        confirmLabel="Confirm Cancellation"
        loading={busy}
        onConfirm={handleCancelRequest}
        onCancel={() => !busy && setCancelReqOpen(false)}
      >
        <div>
          <label className="cf-label" htmlFor="cancel-reason">
            Cancellation Reason *
          </label>
          <textarea
            id="cancel-reason"
            rows={2}
            className="cf-input !h-auto"
            placeholder="Reason for cancelling this request..."
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
          />
        </div>
      </ConfirmModal>

      {/* Chit Done Modal */}
      <ConfirmModal
        open={chitDoneOpen}
        title="Confirm Chit Distribution (Chit Done)"
        subtitle={`${member.fullName} • ${batch.schemeName}`}
        confirmLabel="Confirm Chit Done"
        loading={busy}
        onConfirm={handleChitDone}
        onCancel={() => !busy && setChitDoneOpen(false)}
      >
        <div className="space-y-3">
          <div className="rounded-xl bg-[#f4f7fb] p-3 text-[12px] space-y-1">
            <p>
              Requested Month:{' '}
              <strong>
                {member.requestedMonth ? `Month ${member.requestedMonth}` : 'None'}
              </strong>
            </p>
            <p>
              Distribution Month: <strong>Month {selectedMonth}</strong>
            </p>
            <p>
              Reference Amount (Month {selectedMonth}):{' '}
              <strong>{formatINR(monthRow.amountReceived)}</strong>
            </p>
          </div>

          {member.distributionStatus !== 'Asked for Payment' && (
            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#fff5df] text-[#986b17] text-[12px] font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={allowDirectDist}
                onChange={(e) => setAllowDirectDist(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                Authorize direct distribution without a prior &ldquo;Asked for
                Payment&rdquo; request (explanation required below).
              </span>
            </label>
          )}

          <div>
            <label className="cf-label" htmlFor="dist-amt">
              Actual Distribution Amount (₹) *
            </label>
            <input
              id="dist-amt"
              type="number"
              min={1}
              step={1}
              className="cf-input"
              value={distAmount}
              onChange={(e) => setDistAmount(e.target.value)}
            />
          </div>

          <div>
            <label className="cf-label" htmlFor="dist-rem">
              Distribution Remarks{' '}
              {member.distributionStatus !== 'Asked for Payment'
                ? '(Required) *'
                : '(Optional)'}
            </label>
            <input
              id="dist-rem"
              type="text"
              className="cf-input"
              placeholder="e.g. Disbursed via NEFT"
              value={distRemarks}
              onChange={(e) => setDistRemarks(e.target.value)}
            />
          </div>
        </div>
      </ConfirmModal>

      {/* Edit Member Modal */}
      <ConfirmModal
        open={editOpen}
        title="Edit Member Details"
        confirmLabel="Save Changes"
        loading={busy}
        onConfirm={handleUpdateMember}
        onCancel={() => !busy && setEditOpen(false)}
      >
        <div className="space-y-3">
          <div>
            <label className="cf-label" htmlFor="edit-name">
              Full Name *
            </label>
            <input
              id="edit-name"
              type="text"
              className="cf-input"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
            />
          </div>
          <div>
            <label className="cf-label" htmlFor="edit-mobile">
              Mobile Number *
            </label>
            <input
              id="edit-mobile"
              type="tel"
              className="cf-input"
              value={editMobile}
              onChange={(e) => setEditMobile(e.target.value)}
            />
          </div>
        </div>
      </ConfirmModal>
    </AppShell>
  );
}

function InfoCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-[#f4f7fb] px-3 py-2.5">
      <p className="text-[11px] font-semibold text-[#71839a]">{label}</p>
      <p className="text-[13px] font-extrabold text-[#17395d] mt-0.5 break-words">
        {value}
      </p>
    </div>
  );
}


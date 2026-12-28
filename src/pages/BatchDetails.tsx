import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Lock,
  Phone,
  Search,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import {
  MEMBERS_PER_BATCH,
  getExpectedBatchCollection,
  getMonthFinancialRow,
} from '../config/chitFinancialConfig';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import {
  completeBatch,
  deleteChitBatch,
  subscribeBatch,
  subscribeBatchMembers,
  updateBatchCurrentMonth,
} from '../services/firestore.service';
// TODO: DEV ONLY — remove completeAllPaymentsForBatch after finishing the project.
import { completeAllPaymentsForBatch } from '../services/payment.service';
import type { ChitBatch, ChitMember } from '../types/chit';
import { formatINR, formatPhoneDisplay, getBatchLabel, getTelHref } from '../utils/format';
import { AppShell } from '../components/common/AppShell';
import { ConfirmModal } from '../components/common/ConfirmModal';
import { ErrorState, LoadingState } from '../components/common/StateViews';
import {
  StatusBadge,
  getBatchTone,
  getDistributionTone,
  getPaymentTone,
} from '../components/common/StatusBadge';

export function BatchDetails() {
  const { schemeId = '', batchId = '' } = useParams<{
    schemeId: string;
    batchId: string;
  }>();
  const location = useLocation();
  const isCompletedSection = location.pathname.startsWith('/completed');
  const basePath = isCompletedSection ? '/completed' : '/schemes';
  const navigate = useNavigate();
  const { admin } = useAuth();
  const { showToast } = useToast();

  const [batch, setBatch] = useState<ChitBatch | null>(null);
  const [members, setMembers] = useState<ChitMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedMonth, setSelectedMonth] = useState<number>(1);
  const [monthInitialized, setMonthInitialized] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<string>('ALL');
  const [distFilter, setDistFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'slot' | 'name' | 'payment'>('slot');

  const [completeOpen, setCompleteOpen] = useState(false);
  const [completeRemarks, setCompleteRemarks] = useState('');
  const [completing, setCompleting] = useState(false);
  // TODO: DEV ONLY — remove after finishing the project.
  const [devPayOpen, setDevPayOpen] = useState(false);
  const [devPaying, setDevPaying] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const unsubBatch = subscribeBatch(
      schemeId,
      batchId,
      (b) => {
        setBatch(b);
        if (b && !monthInitialized) {
          setSelectedMonth(b.currentMonth || 1);
          setMonthInitialized(true);
        }
        setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      }
    );

    const unsubMembers = subscribeBatchMembers(
      schemeId,
      batchId,
      setMembers,
      (err) => setError(err.message)
    );

    return () => {
      unsubBatch();
      unsubMembers();
    };
  }, [schemeId, batchId, monthInitialized]);

  const monthRow = useMemo(() => {
    if (!batch) return null;
    return getMonthFinancialRow(batch.financialSchedule, selectedMonth);
  }, [batch, selectedMonth]);

  const analytics = useMemo(() => {
    if (!batch || !monthRow) {
      return {
        perMember: 0,
        expected: 0,
        collected: 0,
        outstanding: 0,
        pct: 0,
        paidCount: 0,
        partialCount: 0,
        unpaidCount: 0,
        askedCount: 0,
        doneCount: 0,
      };
    }

    const expected = getExpectedBatchCollection(
      batch.financialSchedule,
      selectedMonth,
      members.length || MEMBERS_PER_BATCH
    );

    let collected = 0;
    let paidCount = 0;
    let partialCount = 0;
    let unpaidCount = 0;
    let askedCount = 0;
    let doneCount = 0;

    for (const m of members) {
      const mp = m.monthlyPayments?.[selectedMonth];
      if (mp) {
        collected += mp.paidAmount || 0;
        if (mp.status === 'Paid') paidCount++;
        else if (mp.status === 'Partially Paid') partialCount++;
        else unpaidCount++;
      } else {
        unpaidCount++;
      }

      if (m.distributionStatus === 'Asked for Payment') askedCount++;
      if (m.distributionStatus === 'Chit Done') doneCount++;
    }

    const outstanding = Math.max(0, expected - collected);
    const pct = expected > 0 ? Math.min(100, Math.round((collected / expected) * 100)) : 0;

    return {
      perMember: monthRow.collectionPerMember,
      expected,
      collected,
      outstanding,
      pct,
      paidCount,
      partialCount,
      unpaidCount,
      askedCount,
      doneCount,
    };
  }, [batch, monthRow, members, selectedMonth]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = members.filter((m) => {
      const matchesSearch =
        !q ||
        m.fullName.toLowerCase().includes(q) ||
        m.mobileNumber.includes(q);
      const mp = m.monthlyPayments?.[selectedMonth];
      const status = mp?.status ?? 'Not Paid';
      const matchesPay = paymentFilter === 'ALL' || status === paymentFilter;
      const matchesDist =
        distFilter === 'ALL' || m.distributionStatus === distFilter;
      return matchesSearch && matchesPay && matchesDist;
    });

    list.sort((a, b) => {
      if (sortBy === 'name') return a.fullName.localeCompare(b.fullName);
      if (sortBy === 'payment') {
        const order: Record<string, number> = {
          'Not Paid': 0,
          'Partially Paid': 1,
          Paid: 2,
        };
        const sa = a.monthlyPayments?.[selectedMonth]?.status ?? 'Not Paid';
        const sb = b.monthlyPayments?.[selectedMonth]?.status ?? 'Not Paid';
        return (order[sa] ?? 0) - (order[sb] ?? 0);
      }
      return a.slotNumber - b.slotNumber;
    });

    return list;
  }, [members, searchQuery, paymentFilter, distFilter, sortBy, selectedMonth]);

  const handleMonthSelect = async (m: number) => {
    setSelectedMonth(m);
    if (batch && batch.status === 'Active') {
      updateBatchCurrentMonth(schemeId, batchId, m).catch(() => {});
    }
  };

  const handleCompleteBatch = async () => {
    if (!admin || !batch) return;
    if (!completeRemarks.trim()) {
      showToast('Please enter completion confirmation remarks.', 'error');
      return;
    }
    setCompleting(true);
    try {
      await completeBatch({
        schemeId,
        batchId,
        remarks: completeRemarks,
        adminUid: admin.uid,
        adminEmail: admin.email,
      });
      showToast(`${getBatchLabel(batch)} marked as Completed!`);
      setCompleteOpen(false);
      navigate(`/completed/${schemeId}`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to complete batch.',
        'error'
      );
    } finally {
      setCompleting(false);
    }
  };

  // TODO: DEV ONLY — remove after finishing the project.
  const handleDevCompleteAllPayments = async () => {
    if (!admin || !batch) return;
    setDevPaying(true);
    try {
      const result = await completeAllPaymentsForBatch({
        schemeId,
        schemeName: batch.schemeName,
        batchId,
        batchNumber: batch.batchNumber,
        adminUid: admin.uid,
        adminEmail: admin.email,
      });
      if (result.recordsCreated === 0) {
        showToast('All members are already Paid for all 10 months.');
      } else {
        showToast(
          `DEV: Completed ${result.recordsCreated} payment(s) (${formatINR(result.totalAdded)}).`
        );
      }
      setDevPayOpen(false);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to complete all payments.',
        'error'
      );
    } finally {
      setDevPaying(false);
    }
  };

  const handleDeleteBatch = async () => {
    if (!admin || !batch) return;
    const label = getBatchLabel(batch);
    setDeleting(true);
    try {
      await deleteChitBatch({
        schemeId,
        schemeName: batch.schemeName,
        batchId,
        batchLabel: label,
        reason: deleteReason,
        adminUid: admin.uid,
        adminEmail: admin.email,
      });
      showToast(`${label} deleted.`);
      setDeleteOpen(false);
      navigate(`/schemes/${schemeId}`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to delete batch.',
        'error'
      );
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <AppShell title="Batch Dashboard">
        <LoadingState label="Loading batch members and schedule..." />
      </AppShell>
    );
  }

  if (error || !batch) {
    return (
      <AppShell title="Batch Dashboard">
        <ErrorState message={error ?? 'Batch not found.'} />
      </AppShell>
    );
  }

  const isReadOnly = batch.status === 'Completed';

  return (
    <AppShell title={`${batch.schemeName} • ${getBatchLabel(batch)}`}>
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <button
          type="button"
          onClick={() => navigate(`${basePath}/${schemeId}`)}
          className="cf-btn-secondary"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Batches
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone={getBatchTone(batch.status)}>{batch.status}</StatusBadge>
          {isReadOnly && (
            <StatusBadge tone="completed">
              <Lock className="w-3.5 h-3.5" />
              View-Only Archive
            </StatusBadge>
          )}
          {!isReadOnly && (
            <>
              {/* TODO: DEV ONLY — remove Complete Payment button after finishing the project. */}
              <button
                type="button"
                disabled={devPaying}
                onClick={() => setDevPayOpen(true)}
                className="cf-btn-secondary border border-dashed border-[#a66b42] text-[#754426]"
              >
                Complete Payment
              </button>
              <button
                type="button"
                onClick={() => setCompleteOpen(true)}
                className="cf-btn-secondary"
              >
                <CheckCircle2 className="w-4 h-4 text-[#24734d]" />
                Complete Batch
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteOpen(true)}
                className="min-h-[44px] px-4 rounded-xl bg-[#fff0ef] hover:bg-[#ffe3e1] text-[#a43c36] text-[13px] font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                Delete Batch
              </button>
            </>
          )}
        </div>
      </div>

      {/* Batch Metadata Header */}
      <div className="cf-card mb-5">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-[13px]">
          <div>
            <p className="eyebrow-label">SCHEME</p>
            <p className="font-extrabold text-[#17395d] mt-1">{batch.schemeName}</p>
          </div>
          <div>
            <p className="eyebrow-label">BATCH</p>
            <p className="font-extrabold text-[#17395d] mt-1">
              {getBatchLabel(batch)}
            </p>
          </div>
          <div>
            <p className="eyebrow-label">CHIT VALUE</p>
            <p className="font-extrabold text-[#754426] mt-1">
              {formatINR(batch.chitValue)}
            </p>
          </div>
          <div>
            <p className="eyebrow-label">START DATE</p>
            <p className="font-extrabold text-[#17395d] mt-1">{batch.startDate}</p>
          </div>
          <div>
            <p className="eyebrow-label">VIEWING MONTH</p>
            <p className="font-extrabold text-[#24588e] mt-1">
              Month {selectedMonth} of 10
            </p>
          </div>
        </div>
      </div>

      {/* Month Selector (1..10) */}
      <div className="cf-card mb-5">
        <p className="eyebrow-label mb-2.5">SELECT CYCLE MONTH</p>
        <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
          {Array.from({ length: 10 }, (_, idx) => idx + 1).map((m) => {
            const active = m === selectedMonth;
            return (
              <button
                key={m}
                type="button"
                onClick={() => handleMonthSelect(m)}
                className={`min-h-[44px] rounded-xl text-[13px] font-extrabold transition-all cursor-pointer ${
                  active
                    ? 'text-white shadow-sm'
                    : 'bg-[#f4f7fb] text-[#435c77] hover:bg-[#edf2f7]'
                }`}
                style={
                  active
                    ? { background: 'linear-gradient(110deg, #5b3019, #a66b42)' }
                    : undefined
                }
              >
                M{m}
              </button>
            );
          })}
        </div>

        {/* Monthly Analytics Progress Bar */}
        <div className="mt-5 pt-4 border-t border-[#e5ebf2]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <span className="text-[13px] font-bold text-[#17395d]">
              Month {selectedMonth} Collection Progress
            </span>
            <span className="text-[14px] font-extrabold text-[#754426]">
              {analytics.pct}% ({formatINR(analytics.collected)} /{' '}
              {formatINR(analytics.expected)})
            </span>
          </div>
          <div className="h-3 rounded-full bg-[#eef1f5] overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${analytics.pct}%` }}
              transition={{ duration: 0.4 }}
              className="h-full rounded-full"
              style={{ background: 'linear-gradient(110deg, #5b3019, #a66b42)' }}
            />
          </div>
        </div>
      </div>

      {/* 8 Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        <SummaryTile label="Per Member" value={formatINR(analytics.perMember)} />
        <SummaryTile label="Expected (×10)" value={formatINR(analytics.expected)} />
        <SummaryTile
          label="Total Collected"
          value={formatINR(analytics.collected)}
          tone="text-[#276847]"
        />
        <SummaryTile
          label="Outstanding"
          value={formatINR(analytics.outstanding)}
          tone="text-[#a43c36]"
        />
        <SummaryTile label="Paid Members" value={`${analytics.paidCount} / 10`} />
        <SummaryTile
          label="Unpaid / Partial"
          value={`${analytics.unpaidCount} / ${analytics.partialCount}`}
        />
        <SummaryTile label="Asked for Payment" value={String(analytics.askedCount)} />
        <SummaryTile label="Chit Done" value={String(analytics.doneCount)} />
      </div>

      {/* Search, Filters & Sort */}
      <div className="cf-card mb-5">
        <div className="flex items-center gap-2 mb-3">
          <SlidersHorizontal className="w-4 h-4 text-[#754426]" />
          <h2 className="card-heading">Members ({filteredMembers.length} of 10)</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#71839a] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              placeholder="Search name or mobile..."
              className="cf-input !pl-10"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <select
            aria-label="Filter by payment status"
            className="cf-input"
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
          >
            <option value="ALL">All Payment Statuses</option>
            <option value="Paid">Paid</option>
            <option value="Partially Paid">Partially Paid</option>
            <option value="Not Paid">Not Paid</option>
          </select>

          <select
            aria-label="Filter by distribution status"
            className="cf-input"
            value={distFilter}
            onChange={(e) => setDistFilter(e.target.value)}
          >
            <option value="ALL">All Distribution Statuses</option>
            <option value="None">Not Requested</option>
            <option value="Asked for Payment">Asked for Payment</option>
            <option value="Chit Done">Chit Done</option>
          </select>

          <select
            aria-label="Sort members"
            className="cf-input"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'slot' | 'name' | 'payment')}
          >
            <option value="slot">Sort: Slot Order</option>
            <option value="name">Sort: Member Name</option>
            <option value="payment">Sort: Payment Status</option>
          </select>
        </div>
      </div>

      {/* 10 Member Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {filteredMembers.map((member) => {
          const mp = member.monthlyPayments?.[selectedMonth] ?? {
            expectedAmount: analytics.perMember,
            paidAmount: 0,
            outstandingAmount: analytics.perMember,
            status: 'Not Paid',
          };

          return (
            <div
              key={member.id}
              className="cf-card !p-4 sm:!p-5 flex flex-col justify-between gap-3 hover:border-[#b9cde2] transition-colors"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-[#754426]">
                    MEMBER #{member.slotNumber}
                  </p>
                  <h3 className="text-[16px] font-extrabold text-[#17395d] truncate">
                    {member.fullName}
                  </h3>
                  <a
                    href={getTelHref(member.mobileNumber)}
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[#477bb8] hover:underline mt-1 min-h-[36px]"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>{formatPhoneDisplay(member.mobileNumber)}</span>
                  </a>
                </div>

                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  <StatusBadge tone={getPaymentTone(mp.status)}>
                    {mp.status}
                  </StatusBadge>
                  {member.distributionStatus !== 'None' && (
                    <StatusBadge tone={getDistributionTone(member.distributionStatus)}>
                      {member.distributionStatus === 'Asked for Payment'
                        ? `Asked M${member.requestedMonth}`
                        : member.distributionStatus === 'Chit Done'
                          ? `Chit Done (M${member.distributionMonth})`
                          : member.distributionStatus}
                    </StatusBadge>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#f4f7fb] p-3 text-[12px]">
                <div>
                  <p className="text-[#71839a]">Expected</p>
                  <p className="font-extrabold text-[#17395d]">
                    {formatINR(mp.expectedAmount)}
                  </p>
                </div>
                <div>
                  <p className="text-[#71839a]">Paid</p>
                  <p className="font-extrabold text-[#276847]">
                    {formatINR(mp.paidAmount)}
                  </p>
                </div>
                <div>
                  <p className="text-[#71839a]">Outstanding</p>
                  <p className="font-extrabold text-[#a43c36]">
                    {formatINR(mp.outstandingAmount)}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  navigate(
                    `${basePath}/${schemeId}/batches/${batchId}/members/${member.id}?month=${selectedMonth}`
                  )
                }
                className="cf-btn-primary w-full"
              >
                <span>
                  {isReadOnly
                    ? 'View Member Profile'
                    : 'Open Member Profile & Actions'}
                </span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>

      {/* TODO: DEV ONLY — remove Complete Payment modal after finishing the project. */}
      <ConfirmModal
        open={devPayOpen}
        title="DEV: Complete All Payments?"
        subtitle={`Batch #${batch.batchNumber} • All members × Months 1–10`}
        confirmLabel="Mark All Paid"
        loading={devPaying}
        onConfirm={handleDevCompleteAllPayments}
        onCancel={() => !devPaying && setDevPayOpen(false)}
      >
        <p className="text-[13px] text-[#435c77] leading-relaxed">
          This temporary development action will mark every unpaid month (1–10)
          for all <strong>{members.length} members</strong> in this batch as{' '}
          <strong className="text-[#276847]">Paid</strong> using the current
          timestamp.
        </p>
      </ConfirmModal>

      {/* Complete Batch Modal */}
      <ConfirmModal
        open={deleteOpen}
        title={`Delete ${getBatchLabel(batch)}?`}
        subtitle="This permanently deletes the batch, its members, and its payment records."
        confirmLabel="Confirm Delete"
        loading={deleting}
        onConfirm={handleDeleteBatch}
        onCancel={() => !deleting && setDeleteOpen(false)}
      >
        <div className="space-y-3">
          <div className="rounded-xl bg-[#fff0ef] border border-[#f4c7c3] p-3 text-[12px] text-[#a43c36] font-semibold">
            Warning: This action cannot be undone. An audit log entry will be
            preserved in Transactions.
          </div>
          <div>
            <label className="cf-label" htmlFor="delete-reason">
              Reason (Optional)
            </label>
            <textarea
              id="delete-reason"
              rows={2}
              className="cf-input !h-auto"
              placeholder="e.g. Created by mistake / test batch"
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
            />
          </div>
        </div>
      </ConfirmModal>

      <ConfirmModal
        open={completeOpen}
        title={`Complete ${getBatchLabel(batch)}?`}
        subtitle="Marks this batch Completed and archives a read-only snapshot in Completed Chits."
        confirmLabel="Confirm Completion"
        loading={completing}
        onConfirm={handleCompleteBatch}
        onCancel={() => !completing && setCompleteOpen(false)}
      >
        <div className="space-y-3">
          <div className="rounded-xl bg-[#f4f7fb] p-3 text-[12px] text-[#435c77] space-y-1">
            <p>
              Total Collected:{' '}
              <strong className="text-[#17395d]">
                {formatINR(batch.totalCollected)}
              </strong>{' '}
              / {formatINR(batch.totalExpectedAllMonths)}
            </p>
            <p>
              Total Distributed:{' '}
              <strong className="text-[#17395d]">
                {formatINR(batch.totalDistributed)}
              </strong>
            </p>
          </div>
          <div>
            <label className="cf-label" htmlFor="complete-remarks">
              Completion Confirmation Remarks *
            </label>
            <textarea
              id="complete-remarks"
              rows={3}
              className="cf-input !h-auto"
              placeholder="e.g. All 10 months settled and verified."
              value={completeRemarks}
              onChange={(e) => setCompleteRemarks(e.target.value)}
            />
          </div>
        </div>
      </ConfirmModal>
    </AppShell>
  );
}

function SummaryTile({
  label,
  value,
  tone = 'text-[#17395d]',
}: {
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <div className="cf-card !p-3.5 sm:!p-4">
      <p className="text-[11px] font-bold text-[#71839a] uppercase tracking-wider">
        {label}
      </p>
      <p className={`text-[18px] sm:text-[20px] font-extrabold mt-1 ${tone}`}>
        {value}
      </p>
    </div>
  );
}


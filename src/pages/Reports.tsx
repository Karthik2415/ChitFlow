import { useEffect, useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import { useToast } from '../hooks/useToast';
import {
  fetchActiveBatchMembersSummary,
  subscribeAllBatches,
  subscribeAuditLogs,
  subscribeCompletedChits,
} from '../services/firestore.service';
import type { AuditLogEvent, ChitBatch, ChitMember } from '../types/chit';
import { downloadCSV } from '../utils/csv';
import { formatISTDateTime } from '../utils/format';
import { AppShell } from '../components/common/AppShell';
import { LoadingState } from '../components/common/StateViews';

export function Reports() {
  const { showToast } = useToast();
  const [batches, setBatches] = useState<ChitBatch[]>([]);
  const [completed, setCompleted] = useState<ChitBatch[]>([]);
  const [members, setMembers] = useState<ChitMember[]>([]);
  const [logs, setLogs] = useState<AuditLogEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const u1 = subscribeAllBatches(setBatches);
    const u2 = subscribeCompletedChits(setCompleted);
    const u3 = subscribeAuditLogs(setLogs);
    fetchActiveBatchMembersSummary()
      .then(setMembers)
      .finally(() => setLoading(false));

    return () => {
      u1();
      u2();
      u3();
    };
  }, []);

  const exportMonthlyCollection = () => {
    const rows: (string | number)[][] = [];
    for (const b of batches) {
      const bMembers = members.filter((m) => m.batchId === b.id);
      for (let month = 1; month <= 10; month++) {
        const expectedPerMember =
          b.financialSchedule.find((r) => r.month === month)?.collectionPerMember ?? 0;
        const expectedTotal = expectedPerMember * (bMembers.length || 10);
        const collected = bMembers.reduce(
          (sum, m) => sum + (m.monthlyPayments?.[month]?.paidAmount ?? 0),
          0
        );
        rows.push([
          b.schemeName,
          b.batchNumber,
          b.status,
          month,
          expectedPerMember,
          expectedTotal,
          collected,
          Math.max(0, expectedTotal - collected),
        ]);
      }
    }
    downloadCSV(
      'chitflow-monthly-collection-report.csv',
      [
        'Scheme',
        'Batch Number',
        'Status',
        'Month',
        'Expected Per Member',
        'Expected Batch Total',
        'Collected',
        'Outstanding',
      ],
      rows
    );
    showToast('Monthly collection report exported.');
  };

  const exportBatchReport = () => {
    const rows = batches.map((b) => [
      b.schemeName,
      b.batchNumber,
      b.chitValue,
      b.status,
      b.startDate,
      b.currentMonth,
      b.membersCount,
      b.totalExpectedAllMonths,
      b.totalCollected,
      Math.max(0, b.totalExpectedAllMonths - b.totalCollected),
      b.totalDistributed,
    ]);
    downloadCSV(
      'chitflow-batch-report.csv',
      [
        'Scheme',
        'Batch Number',
        'Chit Value',
        'Status',
        'Start Date',
        'Current Month',
        'Members',
        'Total Expected',
        'Total Collected',
        'Outstanding',
        'Total Distributed',
      ],
      rows
    );
    showToast('Batch report exported.');
  };

  const exportMemberPaymentReport = () => {
    const rows = members.map((m) => {
      const b = batches.find((x) => x.id === m.batchId);
      return [
        b?.schemeName ?? m.schemeId,
        b?.batchNumber ?? '',
        m.slotNumber,
        m.fullName,
        m.mobileNumber,
        m.totalPaid,
        m.distributionStatus,
        m.requestedMonth ?? '',
        m.distributionMonth ?? '',
        m.actualDistributionAmount ?? '',
      ];
    });
    downloadCSV(
      'chitflow-member-payment-report.csv',
      [
        'Scheme',
        'Batch Number',
        'Slot',
        'Full Name',
        'Mobile Number',
        'Total Paid',
        'Distribution Status',
        'Requested Month',
        'Distribution Month',
        'Actual Distributed Amount',
      ],
      rows
    );
    showToast('Member payment report exported.');
  };

  const exportDistributionReport = () => {
    const distMembers = members.filter(
      (m) =>
        m.distributionStatus === 'Asked for Payment' ||
        m.distributionStatus === 'Chit Done'
    );
    const rows = distMembers.map((m) => {
      const b = batches.find((x) => x.id === m.batchId);
      return [
        b?.schemeName ?? m.schemeId,
        b?.batchNumber ?? '',
        m.fullName,
        m.mobileNumber,
        m.distributionStatus,
        m.requestedMonth ?? '',
        m.distributionMonth ?? '',
        m.referenceDistributionAmount ?? '',
        m.actualDistributionAmount ?? '',
        formatISTDateTime(m.distributionTimestamp),
      ];
    });
    downloadCSV(
      'chitflow-distribution-report.csv',
      [
        'Scheme',
        'Batch Number',
        'Member Name',
        'Mobile',
        'Status',
        'Requested Month',
        'Distribution Month',
        'Reference Amount',
        'Actual Amount',
        'Distribution Timestamp (IST)',
      ],
      rows
    );
    showToast('Distribution report exported.');
  };

  const exportCompletedChitsReport = () => {
    const rows = completed.map((b) => [
      b.schemeName,
      b.batchNumber,
      b.chitValue,
      b.startDate,
      formatISTDateTime(b.completedAt),
      b.membersCount,
      b.totalCollected,
      b.totalDistributed,
    ]);
    downloadCSV(
      'chitflow-completed-chits-report.csv',
      [
        'Scheme',
        'Batch Number',
        'Chit Value',
        'Start Date',
        'Completion Date (IST)',
        'Members',
        'Total Collected',
        'Total Distributed',
      ],
      rows
    );
    showToast('Completed chits report exported.');
  };

  const exportTransactionReport = () => {
    const rows = logs.map((l) => [
      l.id,
      formatISTDateTime(l.timestamp),
      l.transactionType,
      l.schemeName ?? l.schemeId,
      l.batchNumber ?? l.batchId,
      l.memberName ?? '',
      l.monthNumber ?? '',
      l.amount ?? '',
      l.previousValue ?? '',
      l.newValue ?? '',
      l.remarks,
      l.adminEmail ?? l.adminUid,
    ]);
    downloadCSV(
      'chitflow-transaction-report.csv',
      [
        'Transaction ID',
        'Timestamp (IST)',
        'Type',
        'Scheme',
        'Batch',
        'Member',
        'Month',
        'Amount',
        'Previous Value',
        'New Value',
        'Remarks',
        'Admin',
      ],
      rows
    );
    showToast('Transaction report exported.');
  };

  const reportCards = [
    {
      title: 'Monthly Collection Report',
      description: 'Month-by-month expected vs collected & outstanding per batch.',
      count: `${batches.length * 10} rows`,
      action: exportMonthlyCollection,
    },
    {
      title: 'Batch Report',
      description: 'Summary of all active and completed batches with collection totals.',
      count: `${batches.length} batches`,
      action: exportBatchReport,
    },
    {
      title: 'Member Payment Report',
      description: 'All registered members, total paid amounts, and payout status.',
      count: `${members.length} members`,
      action: exportMemberPaymentReport,
    },
    {
      title: 'Distribution Report',
      description: 'Asked for Payment and Chit Done records with requested & payout months.',
      count: `${members.filter((m) => m.distributionStatus !== 'None').length} records`,
      action: exportDistributionReport,
    },
    {
      title: 'Completed Chit Report',
      description: 'Archived completed batches with start, completion, and distribution totals.',
      count: `${completed.length} completed`,
      action: exportCompletedChitsReport,
    },
    {
      title: 'Transaction Audit Report',
      description: 'Complete immutable ledger of payments, corrections, and admin actions.',
      count: `${logs.length} events`,
      action: exportTransactionReport,
    },
  ];

  return (
    <AppShell title="Reports & CSV Export">
      {loading ? (
        <LoadingState label="Preparing live Firestore reports..." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {reportCards.map((r) => (
            <div key={r.title} className="cf-card flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="w-10 h-10 rounded-xl bg-[#f5e9df] text-[#754426] flex items-center justify-center">
                    <FileSpreadsheet className="w-5 h-5" />
                  </div>
                  <span className="text-[12px] font-bold text-[#71839a]">
                    {r.count}
                  </span>
                </div>
                <h3 className="text-[16px] font-extrabold text-[#17395d]">
                  {r.title}
                </h3>
                <p className="text-[13px] text-[#71839a] mt-1 mb-5 leading-relaxed">
                  {r.description}
                </p>
              </div>
              <button
                type="button"
                onClick={r.action}
                className="cf-btn-primary w-full"
              >
                <Download className="w-4 h-4" />
                Export CSV
              </button>
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}


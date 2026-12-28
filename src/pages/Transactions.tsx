import { useEffect, useMemo, useState } from 'react';
import { History, Search } from 'lucide-react';
import {
  subscribeAllBatches,
  subscribeAuditLogs,
  subscribeSchemes,
} from '../services/firestore.service';
import type { AuditLogEvent, ChitBatch, ChitScheme } from '../types/chit';
import { formatINR, formatISTDateTime, getBatchLabel, toDateObject } from '../utils/format';
import { AppShell } from '../components/common/AppShell';
import { CustomDatePicker } from '../components/common/CustomDatePicker';
import { CustomSelect } from '../components/common/CustomSelect';
import { EmptyState, LoadingState } from '../components/common/StateViews';
import { StatusBadge } from '../components/common/StatusBadge';

export function Transactions() {
  const [logs, setLogs] = useState<AuditLogEvent[]>([]);
  const [schemes, setSchemes] = useState<ChitScheme[]>([]);
  const [batches, setBatches] = useState<ChitBatch[]>([]);
  const [loading, setLoading] = useState(true);

  const [typeFilter, setTypeFilter] = useState('ALL');
  const [schemeFilter, setSchemeFilter] = useState('ALL');
  const [batchFilter, setBatchFilter] = useState('ALL');
  const [memberSearch, setMemberSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  useEffect(() => {
    const u1 = subscribeAuditLogs((data) => {
      setLogs(data);
      setLoading(false);
    });
    const u2 = subscribeSchemes(setSchemes);
    const u3 = subscribeAllBatches(setBatches);
    return () => {
      u1();
      u2();
      u3();
    };
  }, []);

  const filteredLogs = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return logs.filter((ev) => {
      if (typeFilter !== 'ALL' && ev.transactionType !== typeFilter) return false;
      if (schemeFilter !== 'ALL' && ev.schemeId !== schemeFilter) return false;
      if (batchFilter !== 'ALL' && ev.batchId !== batchFilter) return false;
      if (
        q &&
        !(ev.memberName ?? '').toLowerCase().includes(q) &&
        !(ev.remarks ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      if (fromDate || toDate) {
        const dt = toDateObject(ev.timestamp);
        if (!dt) return false;
        const iso = dt.toISOString().slice(0, 10);
        if (fromDate && iso < fromDate) return false;
        if (toDate && iso > toDate) return false;
      }
      return true;
    });
  }, [logs, typeFilter, schemeFilter, batchFilter, memberSearch, fromDate, toDate]);

  return (
    <AppShell title="Transaction History">
      <div className="cf-card mb-5">
        <div className="flex items-center gap-2 mb-3">
          <History className="w-4 h-4 text-[#754426]" />
          <h2 className="card-heading">
            Immutable Audit &amp; Transaction Ledger ({filteredLogs.length})
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#71839a] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              placeholder="Filter by member or remarks..."
              className="cf-input !pl-10"
              value={memberSearch}
              onChange={(e) => setMemberSearch(e.target.value)}
            />
          </div>

          <CustomSelect
            ariaLabel="Transaction Type"
            value={typeFilter}
            onChange={setTypeFilter}
            options={[
              { value: 'ALL', label: 'All Transaction Types' },
              { value: 'PAYMENT_RECEIVED', label: 'Payment Received' },
              { value: 'PARTIAL_PAYMENT', label: 'Partial Payment' },
              { value: 'PAYMENT_CORRECTION', label: 'Payment Correction' },
              { value: 'PAYMENT_REVERSAL', label: 'Payment Reversal' },
              { value: 'ASKED_FOR_PAYMENT', label: 'Asked for Payment' },
              { value: 'REQUEST_CANCELLATION', label: 'Request Cancellation' },
              { value: 'CHIT_DISTRIBUTION', label: 'Chit Distribution' },
              { value: 'BATCH_CREATION', label: 'Batch Creation' },
              { value: 'BATCH_ACTIVATION', label: 'Batch Activation' },
              { value: 'MEMBER_REGISTRATION', label: 'Member Registration' },
              { value: 'MEMBER_UPDATE', label: 'Member Update' },
              { value: 'BATCH_COMPLETION', label: 'Batch Completion' },
              { value: 'BATCH_DELETION', label: 'Batch Deletion' },
            ]}
          />

          <CustomSelect
            ariaLabel="Scheme Filter"
            value={schemeFilter}
            onChange={(val) => {
              setSchemeFilter(val);
              setBatchFilter('ALL');
            }}
            options={[
              { value: 'ALL', label: 'All Schemes' },
              ...schemes.map((s) => ({ value: s.id, label: s.name })),
            ]}
          />

          <CustomSelect
            ariaLabel="Batch Filter"
            value={batchFilter}
            onChange={setBatchFilter}
            options={[
              { value: 'ALL', label: 'All Batches' },
              ...batches
                .filter((b) => schemeFilter === 'ALL' || b.schemeId === schemeFilter)
                .map((b) => ({
                  value: b.id,
                  label: `${b.schemeName} — ${getBatchLabel(b)}`,
                })),
            ]}
          />

          <CustomDatePicker
            ariaLabel="From Date"
            placeholder="From date"
            value={fromDate}
            onChange={setFromDate}
          />

          <CustomDatePicker
            ariaLabel="To Date"
            placeholder="To date"
            value={toDate}
            onChange={setToDate}
          />
        </div>
      </div>

      {loading ? (
        <LoadingState label="Loading transaction audit logs..." />
      ) : filteredLogs.length === 0 ? (
        <EmptyState
          title="No Matching Transactions"
          description="Transactions, payment updates, distribution requests, and batch events appear here in real time."
        />
      ) : (
        <div className="space-y-3">
          {filteredLogs.map((ev) => (
            <div key={ev.id} className="cf-card !p-4">
              <div className="flex flex-wrap items-start justify-between gap-2 mb-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge
                    tone={
                      ev.transactionType.includes('DISTRIBUTION')
                        ? 'success'
                        : ev.transactionType.includes('ASKED')
                          ? 'asked'
                          : ev.transactionType.includes('CORRECTION') ||
                              ev.transactionType.includes('REVERSAL') ||
                              ev.transactionType.includes('CANCELLATION')
                            ? 'error'
                            : 'active'
                    }
                  >
                    {ev.transactionType.replace(/_/g, ' ')}
                  </StatusBadge>
                  {ev.monthNumber && (
                    <span className="text-[12px] font-bold text-[#754426]">
                      Month {ev.monthNumber}
                    </span>
                  )}
                </div>

                <span className="text-[12px] font-semibold text-[#71839a]">
                  {formatISTDateTime(ev.timestamp)}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[14px] font-extrabold text-[#17395d]">
                    {ev.schemeName ?? ev.schemeId}
                    {ev.batchNumber ? ` • Batch #${ev.batchNumber}` : ''}
                    {ev.memberName ? ` • ${ev.memberName}` : ''}
                  </p>
                  <p className="text-[13px] text-[#435c77] mt-0.5">{ev.remarks}</p>
                  {(ev.previousValue || ev.newValue) && (
                    <p className="text-[11px] text-[#71839a] mt-1">
                      {ev.previousValue ? `From: ${ev.previousValue}` : ''}{' '}
                      {ev.newValue ? `→ To: ${ev.newValue}` : ''}
                    </p>
                  )}
                </div>

                {typeof ev.amount === 'number' && (
                  <span className="text-[17px] font-extrabold text-[#17395d]">
                    {formatINR(ev.amount)}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#71839a] mt-2 pt-2 border-t border-[#e5ebf2]">
                Txn ID: {ev.id} • Admin: {ev.adminEmail ?? ev.adminUid}
              </p>
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}


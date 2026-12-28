import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import {
  MEMBERS_PER_BATCH,
  getExpectedBatchCollection,
  getMonthFinancialRow,
} from '../config/chitFinancialConfig';
import { subscribeSchemes } from '../services/firestore.service';
import type { ChitScheme } from '../types/chit';
import { formatINR } from '../utils/format';
import { AppShell } from '../components/common/AppShell';
import { ErrorState, LoadingState } from '../components/common/StateViews';

export function ChitCalculation() {
  const { schemeId } = useParams<{ schemeId: string }>();
  const navigate = useNavigate();
  const [schemes, setSchemes] = useState<ChitScheme[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState(1);

  useEffect(() => {
    const unsub = subscribeSchemes((data) => {
      setSchemes(data);
      setLoading(false);
    });
    return unsub;
  }, []);

  const scheme = schemes.find((s) => s.id === schemeId);

  if (loading) {
    return (
      <AppShell title="Chit Calculation">
        <LoadingState label="Loading financial schedule..." />
      </AppShell>
    );
  }

  if (!scheme) {
    return (
      <AppShell title="Chit Calculation">
        <ErrorState message="Chit scheme not found." />
      </AppShell>
    );
  }

  const activeRow = getMonthFinancialRow(scheme.financialSchedule, selectedMonth);
  const expectedBatch = getExpectedBatchCollection(
    scheme.financialSchedule,
    selectedMonth,
    MEMBERS_PER_BATCH
  );

  return (
    <AppShell title={`${scheme.name} Calculation`}>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <button
          type="button"
          onClick={() => navigate(`/schemes/${scheme.id}`)}
          className="cf-btn-secondary"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Batches
        </button>
        <span className="text-[12px] font-bold text-[#71839a]">
          Config Version: {scheme.activeConfigVersion} • 10 Members / Batch
        </span>
      </div>

      {/* Month Selector Pills (Mobile-friendly) */}
      <div className="cf-card mb-5">
        <p className="eyebrow-label mb-2.5">SELECT MONTH TO INSPECT</p>
        <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
          {scheme.financialSchedule.map((row) => {
            const active = row.month === selectedMonth;
            return (
              <button
                key={row.month}
                type="button"
                onClick={() => setSelectedMonth(row.month)}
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
                M{row.month}
              </button>
            );
          })}
        </div>

        {/* Highlighted Selected Month Details */}
        <div className="mt-5 pt-5 border-t border-[#e5ebf2] grid grid-cols-2 sm:grid-cols-5 gap-3">
          <DetailBox label="Month" value={`Month ${activeRow.month}`} />
          <DetailBox
            label="Auction Amount"
            value={formatINR(activeRow.auctionAmount)}
          />
          <DetailBox
            label="Amount Received"
            value={formatINR(activeRow.amountReceived)}
            accent
          />
          <DetailBox label="Kasar" value={formatINR(activeRow.kasar)} />
          <DetailBox
            label="Collection / Member"
            value={formatINR(activeRow.collectionPerMember)}
            highlight
          />
        </div>
        <div className="mt-3 p-3.5 rounded-xl bg-[#f5e9df] border border-[#eadfd4] flex flex-wrap items-center justify-between gap-2">
          <span className="text-[13px] font-bold text-[#5b3019]">
            Expected Batch Collection (Month {activeRow.month} × 10 Members)
          </span>
          <span className="text-[18px] font-extrabold text-[#5b3019]">
            {formatINR(expectedBatch)}
          </span>
        </div>
      </div>

      {/* Mobile Cards for all 10 months */}
      <div className="md:hidden space-y-3">
        {scheme.financialSchedule.map((row) => {
          const isSelected = row.month === selectedMonth;
          return (
            <button
              key={row.month}
              type="button"
              onClick={() => setSelectedMonth(row.month)}
              className={`w-full text-left cf-card !p-4 transition-all ${
                isSelected ? 'ring-2 ring-[#754426]' : ''
              }`}
            >
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-[15px] font-extrabold text-[#17395d]">
                  Month {row.month}
                </span>
                <span className="text-[15px] font-extrabold text-[#754426]">
                  {formatINR(row.collectionPerMember)} / member
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-[12px]">
                <div>
                  <p className="text-[#71839a]">Auction</p>
                  <p className="font-bold text-[#17395d]">
                    {formatINR(row.auctionAmount)}
                  </p>
                </div>
                <div>
                  <p className="text-[#71839a]">Received</p>
                  <p className="font-bold text-[#276847]">
                    {formatINR(row.amountReceived)}
                  </p>
                </div>
                <div>
                  <p className="text-[#71839a]">Kasar</p>
                  <p className="font-bold text-[#17395d]">{formatINR(row.kasar)}</p>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Desktop Table for all 10 months */}
      <div className="hidden md:block cf-card overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#e5ebf2] text-[11px] font-bold uppercase tracking-wider text-[#71839a]">
              <th className="py-3 px-3">Month</th>
              <th className="py-3 px-3">Auction Amount</th>
              <th className="py-3 px-3">Amount Received</th>
              <th className="py-3 px-3">Kasar</th>
              <th className="py-3 px-3">Collection Per Member</th>
              <th className="py-3 px-3">Expected Batch (×10)</th>
            </tr>
          </thead>
          <tbody>
            {scheme.financialSchedule.map((row) => {
              const isSelected = row.month === selectedMonth;
              return (
                <tr
                  key={row.month}
                  onClick={() => setSelectedMonth(row.month)}
                  className={`border-b border-[#e5ebf2] last:border-0 cursor-pointer transition-colors ${
                    isSelected ? 'bg-[#f5e9df]/60' : 'hover:bg-[#f4f7fb]'
                  }`}
                >
                  <td className="py-3.5 px-3 font-extrabold text-[#17395d]">
                    Month {row.month}
                  </td>
                  <td className="py-3.5 px-3 font-semibold text-[#17395d]">
                    {formatINR(row.auctionAmount)}
                  </td>
                  <td className="py-3.5 px-3 font-bold text-[#276847]">
                    {formatINR(row.amountReceived)}
                  </td>
                  <td className="py-3.5 px-3 font-semibold text-[#435c77]">
                    {formatINR(row.kasar)}
                  </td>
                  <td className="py-3.5 px-3 font-extrabold text-[#754426]">
                    {formatINR(row.collectionPerMember)}
                  </td>
                  <td className="py-3.5 px-3 font-bold text-[#17395d]">
                    {formatINR(row.collectionPerMember * MEMBERS_PER_BATCH)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}

function DetailBox({
  label,
  value,
  highlight,
  accent,
}: {
  label: string;
  value: string;
  highlight?: boolean;
  accent?: boolean;
}) {
  return (
    <div className="rounded-xl bg-[#f4f7fb] p-3">
      <p className="text-[11px] font-semibold text-[#71839a]">{label}</p>
      <p
        className={`text-[16px] font-extrabold mt-0.5 ${
          highlight
            ? 'text-[#754426]'
            : accent
              ? 'text-[#276847]'
              : 'text-[#17395d]'
        }`}
      >
        {value}
      </p>
    </div>
  );
}


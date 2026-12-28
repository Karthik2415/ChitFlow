import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Lock,
  Users,
} from 'lucide-react';
import {
  subscribeCompletedChits,
  subscribeSchemes,
} from '../services/firestore.service';
import type { ChitBatch, ChitScheme } from '../types/chit';
import { formatINR, formatISTDateTime, getBatchLabel } from '../utils/format';
import { AppShell } from '../components/common/AppShell';
import { EmptyState, LoadingState } from '../components/common/StateViews';
import { StatusBadge } from '../components/common/StatusBadge';

export function CompletedChits() {
  const { schemeId } = useParams<{ schemeId?: string }>();
  const navigate = useNavigate();

  const [schemes, setSchemes] = useState<ChitScheme[]>([]);
  const [completedBatches, setCompletedBatches] = useState<ChitBatch[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let schemesLoaded = false;
    let batchesLoaded = false;

    const unsubSchemes = subscribeSchemes((data) => {
      setSchemes(data);
      schemesLoaded = true;
      if (batchesLoaded) setLoading(false);
    });

    const unsubCompleted = subscribeCompletedChits((data) => {
      setCompletedBatches(data);
      batchesLoaded = true;
      if (schemesLoaded) setLoading(false);
    });

    return () => {
      unsubSchemes();
      unsubCompleted();
    };
  }, []);

  const selectedScheme = schemeId
    ? schemes.find((s) => s.id === schemeId)
    : undefined;

  if (schemeId) {
    const schemeBatches = completedBatches
      .filter((b) => b.schemeId === schemeId)
      .sort((a, b) => a.batchNumber - b.batchNumber);

    return (
      <AppShell
        title={
          selectedScheme
            ? `Completed — ${selectedScheme.name}`
            : 'Completed Batches'
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <button
            type="button"
            onClick={() => navigate('/completed')}
            className="cf-btn-secondary"
          >
            <ArrowLeft className="w-4 h-4" />
            All Schemes
          </button>

          <StatusBadge tone="completed">
            <Lock className="w-3.5 h-3.5" />
            View-Only Archive
          </StatusBadge>
        </div>

        {loading ? (
          <LoadingState label="Loading completed batches..." />
        ) : schemeBatches.length === 0 ? (
          <EmptyState
            title="No Completed Batches Yet"
            description={`Completed batches for ${
              selectedScheme?.name ?? 'this scheme'
            } will appear here once finalized.`}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {schemeBatches.map((batch, i) => {
              const pct =
                batch.totalExpectedAllMonths > 0
                  ? Math.min(
                      100,
                      Math.round(
                        (batch.totalCollected / batch.totalExpectedAllMonths) *
                          100
                      )
                    )
                  : 0;
              return (
                <motion.div
                  key={batch.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.04 }}
                  className="cf-card flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <div>
                        <p className="eyebrow-label">{batch.schemeName}</p>
                        <h3 className="text-[19px] font-extrabold text-[#17395d] mt-1">
                          {getBatchLabel(batch)}
                        </h3>
                      </div>
                      <StatusBadge tone="completed">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Completed
                      </StatusBadge>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-[12px] text-[#71839a] mb-3">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        Start: {batch.startDate || '—'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" />
                        {batch.membersCount} Members
                      </span>
                    </div>

                    <p className="text-[12px] text-[#71839a] mb-4">
                      Completed:{' '}
                      <strong className="text-[#17395d]">
                        {formatISTDateTime(batch.completedAt)}
                      </strong>
                    </p>

                    <div className="space-y-2 mb-4">
                      <div className="flex justify-between text-[12px]">
                        <span className="text-[#71839a] font-semibold">
                          Collected
                        </span>
                        <span className="font-extrabold text-[#17395d]">
                          {formatINR(batch.totalCollected)} /{' '}
                          {formatINR(batch.totalExpectedAllMonths)} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#eef1f5] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${pct}%`,
                            background:
                              'linear-gradient(110deg, #5b3019, #a66b42)',
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      navigate(`/completed/${schemeId}/batches/${batch.id}`)
                    }
                    className="cf-btn-primary w-full"
                  >
                    <span>View Batch Details</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </motion.div>
              );
            })}
          </div>
        )}
      </AppShell>
    );
  }

  return (
    <AppShell title="Completed Chits">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <p className="eyebrow-label">READ-ONLY ARCHIVE</p>
          <h2 className="section-heading mt-0.5">
            Select a Chit Scheme to View Completed Batches
          </h2>
        </div>
        <StatusBadge tone="completed">
          <Lock className="w-3.5 h-3.5" />
          View-Only Mode
        </StatusBadge>
      </div>

      {loading ? (
        <LoadingState label="Loading completed chit schemes..." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {schemes.map((scheme) => {
            const sCompleted = completedBatches.filter(
              (b) => b.schemeId === scheme.id
            );
            const totalCollected = sCompleted.reduce(
              (sum, b) => sum + (b.totalCollected || 0),
              0
            );
            const totalDistributed = sCompleted.reduce(
              (sum, b) => sum + (b.totalDistributed || 0),
              0
            );
            return (
              <div
                key={scheme.id}
                className="cf-card flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div>
                      <p className="eyebrow-label">10 MONTHS • 10 MEMBERS</p>
                      <h3 className="text-[20px] font-extrabold text-[#17395d] mt-1">
                        {scheme.name}
                      </h3>
                    </div>
                    <StatusBadge tone="completed">
                      {formatINR(scheme.chitValue)}
                    </StatusBadge>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center my-4">
                    <div className="rounded-xl bg-[#eef1f5] p-2.5">
                      <p className="text-[11px] font-semibold text-[#667589]">
                        Completed
                      </p>
                      <p className="text-[16px] font-extrabold text-[#17395d]">
                        {sCompleted.length}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#edf7f2] p-2.5">
                      <p className="text-[11px] font-semibold text-[#276847]">
                        Collected
                      </p>
                      <p className="text-[13px] font-extrabold text-[#276847] truncate">
                        {formatINR(totalCollected)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#f2ecfb] p-2.5">
                      <p className="text-[11px] font-semibold text-[#62429a]">
                        Paid Out
                      </p>
                      <p className="text-[13px] font-extrabold text-[#62429a] truncate">
                        {formatINR(totalDistributed)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#e5ebf2]">
                  <button
                    type="button"
                    onClick={() => navigate(`/completed/${scheme.id}`)}
                    className="cf-btn-primary w-full"
                  >
                    <span>View Completed Batches</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}

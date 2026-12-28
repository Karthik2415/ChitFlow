import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Calculator,
  Calendar,
  Plus,
  Users,
} from 'lucide-react';
import {
  subscribeAllBatches,
  subscribeSchemeBatches,
  subscribeSchemes,
} from '../services/firestore.service';
import type { ChitBatch, ChitScheme } from '../types/chit';
import { formatINR, getBatchLabel } from '../utils/format';
import { AppShell } from '../components/common/AppShell';
import { EmptyState, LoadingState } from '../components/common/StateViews';
import { StatusBadge, getBatchTone } from '../components/common/StatusBadge';

export function Schemes() {
  const { schemeId } = useParams<{ schemeId?: string }>();
  const navigate = useNavigate();

  const [schemes, setSchemes] = useState<ChitScheme[]>([]);
  const [batches, setBatches] = useState<ChitBatch[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubSchemes = subscribeSchemes((data) => {
      setSchemes(data);
      if (!schemeId) setLoading(false);
    });
    return unsubSchemes;
  }, [schemeId]);

  useEffect(() => {
    if (schemeId) {
      setLoading(true);
      const unsub = subscribeSchemeBatches(schemeId, (data) => {
        setBatches(data);
        setLoading(false);
      });
      return unsub;
    } else {
      const unsub = subscribeAllBatches((data) => {
        setBatches(data);
      });
      return unsub;
    }
  }, [schemeId]);

  const selectedScheme = schemeId
    ? schemes.find((s) => s.id === schemeId)
    : undefined;

  if (schemeId) {
    const ongoingBatches = batches.filter((b) => b.status !== 'Completed');
    return (
      <AppShell title={selectedScheme ? `${selectedScheme.name} Batches` : 'Scheme Batches'}>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <button
            type="button"
            onClick={() => navigate('/schemes')}
            className="cf-btn-secondary"
          >
            <ArrowLeft className="w-4 h-4" />
            All Schemes
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate(`/schemes/${schemeId}/calculation`)}
              className="cf-btn-secondary"
            >
              <Calculator className="w-4 h-4" />
              View Calculation
            </button>
            <button
              type="button"
              onClick={() => navigate(`/schemes/${schemeId}/create-batch`)}
              className="cf-btn-primary"
            >
              <Plus className="w-4 h-4" />
              Add New Batch
            </button>
          </div>
        </div>

        {loading ? (
          <LoadingState label="Loading batches..." />
        ) : ongoingBatches.length === 0 ? (
          <EmptyState
            title="No Active Batches"
            description="Create a new batch to start monthly collections. Completed batches are archived in Completed Chits."
            action={
              <button
                type="button"
                onClick={() => navigate(`/schemes/${schemeId}/create-batch`)}
                className="cf-btn-primary"
              >
                <Plus className="w-4 h-4" />
                Add New Batch
              </button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {ongoingBatches.map((batch, i) => {
              const pct =
                batch.totalExpectedAllMonths > 0
                  ? Math.min(
                      100,
                      Math.round((batch.totalCollected / batch.totalExpectedAllMonths) * 100)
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
                      <StatusBadge tone={getBatchTone(batch.status)}>
                        {batch.status}
                      </StatusBadge>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-[12px] text-[#71839a] mb-4">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        Start: {batch.startDate}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" />
                        {batch.membersCount} Members
                      </span>
                      <span className="font-bold text-[#17395d]">
                        Month {batch.currentMonth}/10
                      </span>
                    </div>

                    <div className="space-y-2 mb-4">
                      <div className="flex justify-between text-[12px]">
                        <span className="text-[#71839a] font-semibold">Collected</span>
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
                            background: 'linear-gradient(110deg, #5b3019, #a66b42)',
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate(`/schemes/${schemeId}/batches/${batch.id}`)}
                    className="cf-btn-primary w-full"
                  >
                    <span>Open Batch Dashboard</span>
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
    <AppShell title="Chit Schemes">
      <div className="mb-5">
        <p className="eyebrow-label">SCHEME DIRECTORY</p>
        <h2 className="section-heading mt-0.5">
          Select a Chit Scheme to Manage Batches
        </h2>
      </div>

      {loading ? (
        <LoadingState label="Loading chit schemes..." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {schemes.map((scheme) => {
            const sBatches = batches.filter(
              (b) => b.schemeId === scheme.id && b.status !== 'Completed'
            );
            const activeCount = sBatches.filter((b) => b.status === 'Active').length;
            const draftCount = sBatches.filter((b) => b.status === 'Draft').length;
            return (
              <div key={scheme.id} className="cf-card flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div>
                      <p className="eyebrow-label">10 MONTHS • 10 MEMBERS</p>
                      <h3 className="text-[20px] font-extrabold text-[#17395d] mt-1">
                        {scheme.name}
                      </h3>
                    </div>
                    <StatusBadge tone="active">{formatINR(scheme.chitValue)}</StatusBadge>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center my-4">
                    <div className="rounded-xl bg-[#f4f7fb] p-2.5">
                      <p className="text-[11px] font-semibold text-[#71839a]">Ongoing</p>
                      <p className="text-[16px] font-extrabold text-[#17395d]">
                        {sBatches.length}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#e7f6ef] p-2.5">
                      <p className="text-[11px] font-semibold text-[#24734d]">Active</p>
                      <p className="text-[16px] font-extrabold text-[#24734d]">
                        {activeCount}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#fff5df] p-2.5">
                      <p className="text-[11px] font-semibold text-[#986b17]">Draft</p>
                      <p className="text-[16px] font-extrabold text-[#986b17]">
                        {draftCount}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5 pt-3 border-t border-[#e5ebf2]">
                  <button
                    type="button"
                    onClick={() => navigate(`/schemes/${scheme.id}`)}
                    className="cf-btn-primary flex-1"
                  >
                    <span>Manage Batches</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`/schemes/${scheme.id}/calculation`)}
                    className="cf-btn-secondary flex-1"
                  >
                    <Calculator className="w-4 h-4" />
                    <span>Calculation</span>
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


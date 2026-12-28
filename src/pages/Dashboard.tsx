import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Calculator,
  CheckCircle2,
  FileBarChart2,
  IndianRupee,
  Layers,
  Plus,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import {
  createCustomScheme,
  subscribeAllBatches,
  subscribeSchemes,
} from '../services/firestore.service';
import type { ChitBatch, ChitScheme } from '../types/chit';
import { formatINR, formatISTDate } from '../utils/format';
import { AppShell } from '../components/common/AppShell';
import { ConfirmModal } from '../components/common/ConfirmModal';
import { ErrorState, LoadingState } from '../components/common/StateViews';
import { StatusBadge } from '../components/common/StatusBadge';

export function Dashboard() {
  const { admin } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [schemes, setSchemes] = useState<ChitScheme[]>([]);
  const [batches, setBatches] = useState<ChitBatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [newSchemeName, setNewSchemeName] = useState('');
  const [newSchemeValue, setNewSchemeValue] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    let schemesLoaded = false;
    let batchesLoaded = false;

    const unsubSchemes = subscribeSchemes(
      (data) => {
        setSchemes(data);
        schemesLoaded = true;
        if (batchesLoaded) setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      }
    );

    const unsubBatches = subscribeAllBatches(
      (data) => {
        setBatches(data);
        batchesLoaded = true;
        if (schemesLoaded) setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      }
    );

    return () => {
      unsubSchemes();
      unsubBatches();
    };
  }, []);

  const stats = useMemo(() => {
    const activeBatches = batches.filter((b) => b.status === 'Active');
    const completedBatches = batches.filter((b) => b.status === 'Completed');
    const totalMembers = batches.reduce((sum, b) => sum + (b.membersCount || 0), 0);
    const totalExpected = batches.reduce(
      (sum, b) => sum + (b.totalExpectedAllMonths || 0),
      0
    );
    const totalCollected = batches.reduce(
      (sum, b) => sum + (b.totalCollected || 0),
      0
    );
    const totalOutstanding = Math.max(0, totalExpected - totalCollected);
    const totalDistributions = batches.reduce(
      (sum, b) => sum + (b.totalDistributed || 0),
      0
    );

    return {
      totalSchemes: schemes.length,
      activeBatchesCount: activeBatches.length,
      completedBatchesCount: completedBatches.length,
      totalMembers,
      totalExpected,
      totalCollected,
      totalOutstanding,
      totalDistributions,
    };
  }, [schemes, batches]);

  const schemeMetrics = useMemo(() => {
    const map = new Map<
      string,
      {
        totalBatches: number;
        activeBatches: number;
        completedBatches: number;
        totalMembers: number;
        totalCollected: number;
        pendingPayments: number;
      }
    >();

    for (const s of schemes) {
      const sBatches = batches.filter((b) => b.schemeId === s.id);
      const totalCollected = sBatches.reduce((sum, b) => sum + (b.totalCollected || 0), 0);
      const totalExpected = sBatches.reduce(
        (sum, b) => sum + (b.totalExpectedAllMonths || 0),
        0
      );
      map.set(s.id, {
        totalBatches: sBatches.length,
        activeBatches: sBatches.filter((b) => b.status === 'Active').length,
        completedBatches: sBatches.filter((b) => b.status === 'Completed').length,
        totalMembers: sBatches.reduce((sum, b) => sum + (b.membersCount || 0), 0),
        totalCollected,
        pendingPayments: Math.max(0, totalExpected - totalCollected),
      });
    }
    return map;
  }, [schemes, batches]);

  const handleCreateScheme = async () => {
    if (!admin) return;
    const valueNum = Number(newSchemeValue);
    if (!newSchemeName.trim() || !Number.isInteger(valueNum) || valueNum < 1000) {
      showToast('Enter a valid scheme name and integer chit value (min ₹1,000).', 'error');
      return;
    }
    setCreating(true);
    try {
      await createCustomScheme(newSchemeName, valueNum, admin.uid);
      showToast(`${newSchemeName.trim()} created successfully.`);
      setCreateOpen(false);
      setNewSchemeName('');
      setNewSchemeValue('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create scheme.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const todayDisplay = formatISTDate(new Date());

  return (
    <AppShell title="Dashboard">
      {/* Welcome Banner */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-2xl p-5 sm:p-7 text-white mb-6 shadow-lg"
        style={{
          background: 'linear-gradient(125deg, #17395d 0%, #173d69 58%, #24588e 100%)',
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[2px] text-white/75 mb-1">
              {todayDisplay} • ASIA/KOLKATA
            </p>
            <h2 className="text-[22px] sm:text-[26px] font-extrabold leading-tight">
              Welcome back, {admin?.displayName?.split(' ')[0] ?? 'Admin'}!
            </h2>
            <p className="text-[13px] sm:text-[14px] text-white/80 mt-1">
              Manage your chit schemes and monitor every transaction.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/completed"
              className="min-h-[44px] px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white text-[13px] font-bold inline-flex items-center gap-2 transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              Completed Chits
            </Link>
            <Link
              to="/reports"
              className="min-h-[44px] px-4 rounded-xl bg-white text-[#17395d] hover:bg-[#f4f7fb] text-[13px] font-bold inline-flex items-center gap-2 transition-colors"
            >
              <FileBarChart2 className="w-4 h-4" />
              Reports &amp; CSV
            </Link>
          </div>
        </div>
      </motion.section>

      {loading ? (
        <LoadingState label="Syncing Firestore dashboard..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => window.location.reload()} />
      ) : (
        <>
          {/* 8 Statistics Cards */}
          <section className="mb-7">
            <p className="eyebrow-label mb-3">LIVE FINANCIAL OVERVIEW</p>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <StatCard
                label="Total Chit Schemes"
                value={String(stats.totalSchemes)}
                icon={<Layers className="w-4 h-4 text-[#754426]" />}
              />
              <StatCard
                label="Active Batches"
                value={String(stats.activeBatchesCount)}
                icon={<CheckCircle2 className="w-4 h-4 text-[#24734d]" />}
              />
              <StatCard
                label="Total Members"
                value={String(stats.totalMembers)}
                icon={<Users className="w-4 h-4 text-[#477bb8]" />}
              />
              <StatCard
                label="Completed Batches"
                value={String(stats.completedBatchesCount)}
                icon={<CheckCircle2 className="w-4 h-4 text-[#667589]" />}
              />
              <StatCard
                label="Expected Collection"
                value={formatINR(stats.totalExpected)}
                icon={<IndianRupee className="w-4 h-4 text-[#17395d]" />}
              />
              <StatCard
                label="Amount Collected"
                value={formatINR(stats.totalCollected)}
                icon={<Wallet className="w-4 h-4 text-[#276847]" />}
                tone="success"
              />
              <StatCard
                label="Outstanding Amount"
                value={formatINR(stats.totalOutstanding)}
                icon={<IndianRupee className="w-4 h-4 text-[#a43c36]" />}
                tone="warning"
              />
              <StatCard
                label="Chit Distributions"
                value={formatINR(stats.totalDistributions)}
                icon={<IndianRupee className="w-4 h-4 text-[#62429a]" />}
              />
            </div>
          </section>

          {/* Chit Schemes Section */}
          <section>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <p className="eyebrow-label">CHIT SCHEMES</p>
                <h2 className="section-heading mt-0.5">
                  Active Schemes &amp; Schedules
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="cf-btn-secondary"
              >
                <Plus className="w-4 h-4" />
                Add Scheme
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {schemes.map((scheme, idx) => {
                const m = schemeMetrics.get(scheme.id);
                return (
                  <motion.div
                    key={scheme.id}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.05 }}
                    className="cf-card flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-4">
                        <div>
                          <span className="eyebrow-label">10 MONTHS • 10 MEMBERS</span>
                          <h3 className="text-[20px] font-extrabold text-[#17395d] mt-1">
                            {scheme.name}
                          </h3>
                        </div>
                        <StatusBadge tone={scheme.isDefault ? 'active' : 'upcoming'}>
                          {formatINR(scheme.chitValue)}
                        </StatusBadge>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 text-[13px] mb-5">
                        <MetricPill label="Total Batches" value={String(m?.totalBatches ?? 0)} />
                        <MetricPill label="Active Batches" value={String(m?.activeBatches ?? 0)} />
                        <MetricPill
                          label="Completed"
                          value={String(m?.completedBatches ?? 0)}
                        />
                        <MetricPill label="Total Members" value={String(m?.totalMembers ?? 0)} />
                        <MetricPill
                          label="Total Collection"
                          value={formatINR(m?.totalCollected ?? 0)}
                        />
                        <MetricPill
                          label="Pending Balance"
                          value={formatINR(m?.pendingPayments ?? 0)}
                        />
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2.5 pt-3 border-t border-[#e5ebf2]">
                      <button
                        type="button"
                        onClick={() => navigate(`/schemes/${scheme.id}`)}
                        className="cf-btn-primary flex-1"
                      >
                        <span>View Batches</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/schemes/${scheme.id}/calculation`)}
                        className="cf-btn-secondary flex-1"
                      >
                        <Calculator className="w-4 h-4" />
                        <span>View Calculation</span>
                      </button>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </section>
        </>
      )}

      <ConfirmModal
        open={createOpen}
        title="Create Additional Chit Scheme"
        subtitle="Creates a 10-month, 10-member scheme with proportional financial schedule."
        confirmLabel="Create Scheme"
        loading={creating}
        onConfirm={handleCreateScheme}
        onCancel={() => !creating && setCreateOpen(false)}
      >
        <div className="space-y-3">
          <div>
            <label className="cf-label" htmlFor="scheme-name">
              Scheme Name
            </label>
            <input
              id="scheme-name"
              type="text"
              className="cf-input"
              placeholder="e.g. ₹2,00,000 Chit"
              value={newSchemeName}
              onChange={(e) => setNewSchemeName(e.target.value)}
            />
          </div>
          <div>
            <label className="cf-label" htmlFor="scheme-value">
              Chit Value (Integer Rupees)
            </label>
            <input
              id="scheme-value"
              type="number"
              min={1000}
              step={1000}
              className="cf-input"
              placeholder="e.g. 200000"
              value={newSchemeValue}
              onChange={(e) => setNewSchemeValue(e.target.value)}
            />
          </div>
        </div>
      </ConfirmModal>
    </AppShell>
  );
}

function StatCard({
  label,
  value,
  icon,
  tone,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  tone?: 'success' | 'warning';
}) {
  const valueColor =
    tone === 'success'
      ? 'text-[#276847]'
      : tone === 'warning'
        ? 'text-[#a43c36]'
        : 'text-[#17395d]';

  return (
    <div className="cf-card !p-4 sm:!p-5">
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="text-[11px] font-bold text-[#71839a] uppercase tracking-wider leading-tight">
          {label}
        </span>
        <div className="w-8 h-8 rounded-lg bg-[#f4f7fb] flex items-center justify-center shrink-0">
          {icon}
        </div>
      </div>
      <div className={`font-heading font-extrabold text-[20px] sm:text-[26px] tracking-tight truncate ${valueColor}`}>
        {value}
      </div>
    </div>
  );
}

function MetricPill({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-[#f4f7fb] px-3 py-2">
      <p className="text-[11px] font-semibold text-[#71839a]">{label}</p>
      <p className="text-[14px] font-extrabold text-[#17395d] mt-0.5 truncate">{value}</p>
    </div>
  );
}


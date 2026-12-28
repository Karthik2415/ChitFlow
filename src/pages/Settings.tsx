import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  FileBarChart2,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { AppShell } from '../components/common/AppShell';

export function Settings() {
  const { admin, logout } = useAuth();

  return (
    <AppShell title="Settings">
      <div className="max-w-2xl space-y-5">
        {/* Admin Profile Card */}
        <section className="cf-card">
          <p className="eyebrow-label mb-3">ADMINISTRATOR ACCOUNT</p>
          <div className="flex items-center gap-4">
            {admin?.photoURL ? (
              <img
                src={admin.photoURL}
                alt={admin.displayName}
                className="w-14 h-14 rounded-full object-cover border border-[#d8e3ef]"
              />
            ) : (
              <div className="w-14 h-14 rounded-full bg-[#754426] text-white text-[20px] font-extrabold flex items-center justify-center">
                {admin?.displayName?.[0]?.toUpperCase() ?? 'A'}
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-[18px] font-extrabold text-[#17395d] truncate">
                {admin?.displayName ?? 'Administrator'}
              </h2>
              <p className="text-[13px] text-[#71839a] truncate">{admin?.email}</p>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#e7f6ef] text-[#24734d] text-[11px] font-bold mt-2">
                <ShieldCheck className="w-3.5 h-3.5" />
                Authorized Admin ({admin?.role})
              </div>
            </div>
          </div>
        </section>

        {/* Quick Links (helpful on mobile) */}
        <section className="cf-card space-y-3">
          <p className="eyebrow-label">ARCHIVE &amp; EXPORTS</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Link to="/completed" className="cf-btn-secondary w-full">
              <CheckCircle2 className="w-4 h-4 text-[#24734d]" />
              Completed Chits Archive
            </Link>
            <Link to="/reports" className="cf-btn-secondary w-full">
              <FileBarChart2 className="w-4 h-4 text-[#754426]" />
              Reports &amp; CSV Export
            </Link>
          </div>
        </section>

        {/* Security & Sign Out */}
        <section className="cf-card">
          <p className="eyebrow-label mb-2">SESSION</p>
          <p className="text-[13px] text-[#435c77] mb-4">
            Your session is persisted securely with Firebase Authentication. All
            timestamps are formatted in <strong>Asia/Kolkata (IST)</strong>.
          </p>
          <button
            type="button"
            onClick={logout}
            className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-[#fff0ef] hover:bg-[#ffe3e1] text-[#a43c36] font-bold text-[13px] inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign Out of CHITFLOW
          </button>
        </section>
      </div>
    </AppShell>
  );
}


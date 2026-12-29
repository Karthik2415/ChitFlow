import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  FileBarChart2,
  KeyRound,
  Lock,
  LogOut,
  ShieldCheck,
  Trash2,
  User,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import {
  removeAppPassword,
  setAppPassword,
  verifyAppPassword,
} from '../services/security.service';
import { AppShell } from '../components/common/AppShell';
import { StatusBadge } from '../components/common/StatusBadge';

export function Settings() {
  const {
    admin,
    logout,
    appLockEnabled,
    appLockHash,
    refreshAppLock,
    lockApp,
  } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'account' | 'security'>('account');

  // Password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [removeCurrentPassword, setRemoveCurrentPassword] = useState('');
  const [showRemoveForm, setShowRemoveForm] = useState(false);

  const digitsOnly4 = (val: string) => val.replace(/\D/g, '').slice(0, 4);

  const handleSavePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!admin) return;

    if (appLockEnabled && appLockHash) {
      if (!/^\d{4}$/.test(currentPassword)) {
        showToast('Enter your current 4-digit PIN to update it.', 'error');
        return;
      }
      const valid = await verifyAppPassword(admin.uid, currentPassword, appLockHash);
      if (!valid) {
        showToast('Current PIN is incorrect.', 'error');
        return;
      }
    }

    if (!/^\d{4}$/.test(newPassword)) {
      showToast('PIN must be exactly 4 numeric digits.', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast('New PIN and confirmation PIN do not match.', 'error');
      return;
    }

    setSaving(true);
    try {
      await setAppPassword(admin.uid, newPassword);
      await refreshAppLock();
      showToast(
        appLockEnabled
          ? 'App PIN updated successfully.'
          : '4-digit app PIN enabled for your account.'
      );
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to save app PIN.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRemovePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!admin || !appLockHash) return;

    if (!/^\d{4}$/.test(removeCurrentPassword)) {
      showToast('Enter your current 4-digit PIN to disable app lock.', 'error');
      return;
    }
    const valid = await verifyAppPassword(admin.uid, removeCurrentPassword, appLockHash);
    if (!valid) {
      showToast('Current PIN is incorrect.', 'error');
      return;
    }

    setRemoving(true);
    try {
      await removeAppPassword(admin.uid);
      await refreshAppLock();
      showToast('App lock PIN removed.');
      setRemoveCurrentPassword('');
      setShowRemoveForm(false);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to remove app PIN.',
        'error'
      );
    } finally {
      setRemoving(false);
    }
  };

  return (
    <AppShell title="Settings">
      <div className="max-w-2xl space-y-5">
        {/* Tabs */}
        <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-white border border-[#e5ebf2] w-fit">
          <button
            type="button"
            onClick={() => setTab('account')}
            className={`min-h-[42px] px-4 rounded-xl text-[13px] font-bold inline-flex items-center gap-2 transition-colors cursor-pointer ${
              tab === 'account'
                ? 'bg-[#edf4fb] text-[#24588e]'
                : 'text-[#435c77] hover:bg-[#f4f7fb]'
            }`}
          >
            <User className="w-4 h-4" />
            Account
          </button>
          <button
            type="button"
            onClick={() => setTab('security')}
            className={`min-h-[42px] px-4 rounded-xl text-[13px] font-bold inline-flex items-center gap-2 transition-colors cursor-pointer ${
              tab === 'security'
                ? 'bg-[#edf4fb] text-[#24588e]'
                : 'text-[#435c77] hover:bg-[#f4f7fb]'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            Security
          </button>
        </div>

        {tab === 'account' ? (
          <>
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
                    Private Admin Workspace ({admin?.role})
                  </div>
                </div>
              </div>
              <p className="text-[12px] text-[#71839a] mt-4 pt-3 border-t border-[#e5ebf2]">
                Your chit schemes, batches, members, payments, completed chits, and
                audit logs are completely isolated to your Google administrator account.
              </p>
            </section>

            {/* Quick Links */}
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

            {/* Session */}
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
          </>
        ) : (
          <>
            {/* App Lock Status Card */}
            <section className="cf-card">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-[#f5e9df] text-[#754426] flex items-center justify-center">
                    <KeyRound className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="eyebrow-label">4-DIGIT APP PIN</p>
                    <h2 className="section-heading">
                      {appLockEnabled ? 'Edit App PIN' : 'Set App PIN'}
                    </h2>
                  </div>
                </div>
                <StatusBadge tone={appLockEnabled ? 'active' : 'completed'}>
                  {appLockEnabled ? 'Enabled' : 'Not Set'}
                </StatusBadge>
              </div>

              <p className="text-[13px] text-[#435c77] mb-5 leading-relaxed">
                Protect your dashboard with a private <strong>4-digit PIN</strong>{' '}
                whenever CHITFLOW is opened. Each administrator has their own
                independent PIN, stored securely as a salted SHA-256 hash.
              </p>

              <form onSubmit={handleSavePassword} className="space-y-4">
                {appLockEnabled && (
                  <div>
                    <label className="cf-label" htmlFor="sec-current-pw">
                      Current 4-Digit PIN *
                    </label>
                    <input
                      id="sec-current-pw"
                      type={showPasswords ? 'text' : 'password'}
                      inputMode="numeric"
                      maxLength={4}
                      className="cf-input tracking-[0.4em] font-bold placeholder:tracking-normal placeholder:font-normal"
                      placeholder="Enter current PIN"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(digitsOnly4(e.target.value))}
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="cf-label" htmlFor="sec-new-pw">
                      {appLockEnabled ? 'New 4-Digit PIN *' : '4-Digit PIN *'}
                    </label>
                    <input
                      id="sec-new-pw"
                      type={showPasswords ? 'text' : 'password'}
                      inputMode="numeric"
                      maxLength={4}
                      className="cf-input tracking-[0.4em] font-bold placeholder:tracking-normal placeholder:font-normal"
                      placeholder="e.g. 1234"
                      value={newPassword}
                      onChange={(e) => setNewPassword(digitsOnly4(e.target.value))}
                    />
                  </div>
                  <div>
                    <label className="cf-label" htmlFor="sec-confirm-pw">
                      Confirm 4-Digit PIN *
                    </label>
                    <input
                      id="sec-confirm-pw"
                      type={showPasswords ? 'text' : 'password'}
                      inputMode="numeric"
                      maxLength={4}
                      className="cf-input tracking-[0.4em] font-bold placeholder:tracking-normal placeholder:font-normal"
                      placeholder="Re-enter 4-digit PIN"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(digitsOnly4(e.target.value))}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowPasswords((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[#435c77] hover:text-[#17395d] cursor-pointer"
                  >
                    {showPasswords ? (
                      <>
                        <EyeOff className="w-4 h-4" /> Hide PIN
                      </>
                    ) : (
                      <>
                        <Eye className="w-4 h-4" /> Show PIN
                      </>
                    )}
                  </button>

                  <button
                    type="submit"
                    disabled={saving}
                    className="cf-btn-primary"
                  >
                    <KeyRound className="w-4 h-4" />
                    {saving
                      ? 'Saving...'
                      : appLockEnabled
                        ? 'Update PIN'
                        : 'Set App PIN'}
                  </button>
                </div>
              </form>
            </section>

            {/* Quick Lock & Remove Controls */}
            {appLockEnabled && (
              <section className="cf-card space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="card-heading">Lock &amp; Manage PIN</h3>
                    <p className="text-[12px] text-[#71839a] mt-0.5">
                      Lock your workspace immediately or remove the 4-digit PIN.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={lockApp}
                      className="cf-btn-secondary"
                    >
                      <Lock className="w-4 h-4 text-[#754426]" />
                      Lock App Now
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowRemoveForm((v) => !v)}
                      className="min-h-[44px] px-4 rounded-xl bg-[#fff0ef] hover:bg-[#ffe3e1] text-[#a43c36] text-[13px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      Remove
                    </button>
                  </div>
                </div>

                {showRemoveForm && (
                  <form
                    onSubmit={handleRemovePassword}
                    className="pt-4 border-t border-[#e5ebf2] flex flex-col sm:flex-row gap-3"
                  >
                    <input
                      type={showPasswords ? 'text' : 'password'}
                      inputMode="numeric"
                      maxLength={4}
                      className="cf-input flex-1 tracking-[0.4em] font-bold placeholder:tracking-normal placeholder:font-normal"
                      placeholder="Enter current 4-digit PIN to remove"
                      value={removeCurrentPassword}
                      onChange={(e) =>
                        setRemoveCurrentPassword(digitsOnly4(e.target.value))
                      }
                    />
                    <button
                      type="submit"
                      disabled={removing}
                      className="min-h-[44px] px-5 rounded-xl bg-[#a43c36] text-white font-bold text-[13px] hover:bg-[#8d332d] cursor-pointer disabled:opacity-55"
                    >
                      {removing ? 'Removing...' : 'Confirm Remove'}
                    </button>
                  </form>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}

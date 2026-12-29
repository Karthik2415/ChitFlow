import { useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, Eye, EyeOff, Lock, LogOut } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { verifyAppPassword } from '../../services/security.service';
import { BrandLogo } from './BrandLogo';

export function AppLockScreen() {
  const { admin, appLockHash, unlockApp, logout } = useAuth();
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const verifyPinValue = async (value: string) => {
    if (!admin || !appLockHash) return;
    if (!/^\d{4}$/.test(value)) {
      setError('Enter your 4-digit PIN.');
      return;
    }
    setChecking(true);
    setError(null);
    try {
      const ok = await verifyAppPassword(admin.uid, value, appLockHash);
      if (ok) {
        unlockApp();
      } else {
        setError('Incorrect PIN. Please try again.');
        setPin('');
      }
    } catch {
      setError('Could not verify PIN. Please try again.');
    } finally {
      setChecking(false);
    }
  };

  const handleUnlock = async (e: FormEvent) => {
    e.preventDefault();
    await verifyPinValue(pin);
  };

  const handlePinChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 4);
    setPin(digits);
    setError(null);
    if (digits.length === 4 && !checking) {
      void verifyPinValue(digits);
    }
  };

  return (
    <div
      className="min-h-screen w-full flex items-center justify-center p-4 sm:p-6"
      style={{
        background:
          'radial-gradient(circle at 15% 20%, rgba(166, 107, 66, 0.16), transparent 45%), radial-gradient(circle at 85% 80%, rgba(71, 123, 184, 0.2), transparent 50%), linear-gradient(135deg, #f4f7fb 0%, #e7eff8 100%)',
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        className="cf-glass-card w-full max-w-[420px] p-6 sm:p-8"
      >
        <div className="flex items-center justify-between gap-2 mb-6">
          <BrandLogo />
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#f5e9df] text-[#754426] text-[11px] font-bold">
            <Lock className="w-3.5 h-3.5" />
            PIN Locked
          </span>
        </div>

        <div className="mb-5">
          <p className="eyebrow-label mb-1">SECURITY LOCK</p>
          <h1 className="text-[22px] font-extrabold text-[#17395d]">
            Welcome back, {admin?.displayName?.split(' ')[0] ?? 'Admin'}
          </h1>
          <p className="text-[13px] text-[#71839a] mt-1">
            Enter your 4-digit PIN to unlock your CHITFLOW dashboard.
          </p>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-[#fff0ef] border border-[#f4c7c3] text-[#a43c36] flex items-center gap-2 text-[13px] font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleUnlock} className="space-y-4">
          <div>
            <label className="cf-label" htmlFor="app-unlock-pin">
              4-Digit PIN
            </label>
            <div className="relative">
              <input
                id="app-unlock-pin"
                type={showPin ? 'text' : 'password'}
                inputMode="numeric"
                pattern="[0-9]{4}"
                maxLength={4}
                autoComplete="one-time-code"
                autoFocus
                disabled={checking}
                className="cf-input !pr-11 text-center text-[22px] font-extrabold tracking-[0.65em] placeholder:tracking-normal placeholder:text-[14px] placeholder:font-semibold"
                placeholder="Enter 4-digit PIN"
                value={pin}
                onChange={(e) => handlePinChange(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowPin((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-lg text-[#71839a] hover:text-[#17395d] cursor-pointer"
                aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
              >
                {showPin ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={checking || pin.length !== 4}
            className="cf-btn-primary w-full min-h-[48px]"
          >
            <Lock className="w-4 h-4" />
            {checking ? 'Verifying PIN...' : 'Unlock CHITFLOW'}
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-[#e5ebf2] flex items-center justify-between gap-2 text-[12px]">
          <span className="text-[#71839a] truncate">{admin?.email}</span>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1 font-bold text-[#a43c36] hover:underline shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </motion.div>
    </div>
  );
}

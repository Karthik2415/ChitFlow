import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { AlertCircle, Loader2, ShieldCheck } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { isFirebaseConfigured } from '../config/firebase';
import { BrandLogo } from '../components/common/BrandLogo';

export function Login() {
  const { admin, loading, authError, loginWithGoogle, clearError } = useAuth();
  const [signingIn, setSigningIn] = useState(false);

  if (!loading && admin) {
    return <Navigate to="/" replace />;
  }

  const handleGoogleLogin = async () => {
    clearError();
    setSigningIn(true);
    try {
      await loginWithGoogle();
    } catch {
      // Error surfaced via authError
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div
      className="min-h-screen w-full flex items-center justify-center p-4 sm:p-6 relative overflow-hidden"
      style={{
        background:
          'radial-gradient(circle at 15% 20%, rgba(166, 107, 66, 0.16), transparent 45%), radial-gradient(circle at 85% 80%, rgba(71, 123, 184, 0.2), transparent 50%), linear-gradient(135deg, #f4f7fb 0%, #e7eff8 100%)',
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="cf-glass-card w-full max-w-[560px] p-6 sm:p-10"
      >
        <div className="flex items-center justify-between gap-3 mb-7">
          <BrandLogo />
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#e7f6ef] text-[#24734d] text-[11px] font-bold">
            <ShieldCheck className="w-3.5 h-3.5" />
            Admin Only
          </span>
        </div>

        <div className="mb-7">
          <p className="eyebrow-label mb-2">CHIT FUND OPERATIONS</p>
          <h1 className="text-[26px] sm:text-[30px] font-extrabold text-[#17395d] leading-tight">
            Sign in to CHITFLOW
          </h1>
          <p className="text-[14px] text-[#71839a] mt-2 leading-relaxed">
            Manage chit schemes, 10-member batches, monthly installments, payment
            requests, and verified distributions from one secure console.
          </p>
        </div>

        {!isFirebaseConfigured && (
          <div className="mb-5 p-4 rounded-xl bg-[#fff5df] border border-[#f0d8a8] text-[#986b17] text-[13px] leading-relaxed">
            <p className="font-bold mb-1">Firebase Environment Not Configured</p>
            <p>
              Copy <code className="font-mono">.env.example</code> to{' '}
              <code className="font-mono">.env</code> and set your{' '}
              <code className="font-mono">VITE_FIREBASE_*</code> and{' '}
              <code className="font-mono">VITE_ADMIN_EMAILS</code> values.
            </p>
          </div>
        )}

        {authError && (
          <div className="mb-5 p-3.5 rounded-xl bg-[#fff0ef] border border-[#f4c7c3] text-[#a43c36] flex items-start gap-2.5 text-[13px]">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <span className="font-semibold">{authError}</span>
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogleLogin}
          disabled={loading || signingIn || !isFirebaseConfigured}
          className="cf-btn-primary w-full min-h-[50px] text-[14px]"
        >
          {signingIn || loading ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Verifying Administrator Session...</span>
            </>
          ) : (
            <>
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#ffffff"
                  d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
                />
              </svg>
              <span>Continue with Google</span>
            </>
          )}
        </button>

        <div className="mt-6 pt-5 border-t border-[#e5ebf2] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[12px] text-[#71839a]">
          <span>Protected by Firebase Auth &amp; Admin Allowlist</span>
          <span className="font-semibold text-[#17395d]">IST (Asia/Kolkata)</span>
        </div>
      </motion.div>
    </div>
  );
}


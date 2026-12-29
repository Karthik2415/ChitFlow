import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  logoutAdmin,
  signInWithGoogle,
  subscribeAuthState,
} from '../services/auth.service';
import { seedDefaultSchemesIfNeeded } from '../services/firestore.service';
import { getAppLockStatus } from '../services/security.service';
import type { AdminUser } from '../types/chit';

function getUnlockSessionKey(uid: string): string {
  return `chitflow_unlocked_${uid}`;
}

interface AuthContextValue {
  admin: AdminUser | null;
  loading: boolean;
  authError: string | null;
  appLockEnabled: boolean;
  appLockHash: string | null;
  isAppLocked: boolean;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
  unlockApp: () => void;
  lockApp: () => void;
  refreshAppLock: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [appLockEnabled, setAppLockEnabled] = useState(false);
  const [appLockHash, setAppLockHash] = useState<string | null>(null);
  const [isAppLocked, setIsAppLocked] = useState(false);

  const loadAppLock = useCallback(async (uid: string) => {
    try {
      const status = await getAppLockStatus(uid);
      setAppLockEnabled(status.enabled);
      setAppLockHash(status.passwordHash);
      if (status.enabled) {
        const alreadyUnlocked = sessionStorage.getItem(getUnlockSessionKey(uid)) === 'true';
        setIsAppLocked(!alreadyUnlocked);
      } else {
        setIsAppLocked(false);
      }
    } catch {
      setAppLockEnabled(false);
      setAppLockHash(null);
      setIsAppLocked(false);
    }
  }, []);

  useEffect(() => {
    const unsub = subscribeAuthState(async (verifiedAdmin, err) => {
      setAdmin(verifiedAdmin);
      if (err) setAuthError(err);
      if (verifiedAdmin) {
        await Promise.all([
          seedDefaultSchemesIfNeeded(verifiedAdmin.uid).catch((seedErr) => {
            console.error('Default scheme seeding error:', seedErr);
          }),
          loadAppLock(verifiedAdmin.uid),
        ]);
      } else {
        setAppLockEnabled(false);
        setAppLockHash(null);
        setIsAppLocked(false);
      }
      setLoading(false);
    });
    return unsub;
  }, [loadAppLock]);

  const loginWithGoogle = async () => {
    setAuthError(null);
    setLoading(true);
    try {
      const verified = await signInWithGoogle();
      setAdmin(verified);
      await Promise.all([
        seedDefaultSchemesIfNeeded(verified.uid),
        loadAppLock(verified.uid),
      ]);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Google sign-in failed. Please try again.';
      setAuthError(msg);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    setLoading(true);
    try {
      if (admin) {
        sessionStorage.removeItem(getUnlockSessionKey(admin.uid));
      }
      await logoutAdmin();
      setAdmin(null);
      setAppLockEnabled(false);
      setAppLockHash(null);
      setIsAppLocked(false);
    } finally {
      setLoading(false);
    }
  };

  const unlockApp = () => {
    if (admin) {
      sessionStorage.setItem(getUnlockSessionKey(admin.uid), 'true');
    }
    setIsAppLocked(false);
  };

  const lockApp = () => {
    if (admin && appLockEnabled) {
      sessionStorage.removeItem(getUnlockSessionKey(admin.uid));
      setIsAppLocked(true);
    }
  };

  const refreshAppLock = async () => {
    if (!admin) return;
    const status = await getAppLockStatus(admin.uid);
    setAppLockEnabled(status.enabled);
    setAppLockHash(status.passwordHash);
    if (!status.enabled) {
      setIsAppLocked(false);
    } else {
      // Keep current session unlocked right after admin sets/updates password
      sessionStorage.setItem(getUnlockSessionKey(admin.uid), 'true');
      setIsAppLocked(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        admin,
        loading,
        authError,
        appLockEnabled,
        appLockHash,
        isAppLocked,
        loginWithGoogle,
        logout,
        clearError: () => setAuthError(null),
        unlockApp,
        lockApp,
        refreshAppLock,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}

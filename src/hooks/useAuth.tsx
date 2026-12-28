import {
  createContext,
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
import type { AdminUser } from '../types/chit';

interface AuthContextValue {
  admin: AdminUser | null;
  loading: boolean;
  authError: string | null;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeAuthState((verifiedAdmin, err) => {
      setAdmin(verifiedAdmin);
      if (err) setAuthError(err);
      setLoading(false);
      if (verifiedAdmin) {
        seedDefaultSchemesIfNeeded(verifiedAdmin.uid).catch((seedErr) => {
          console.error('Default scheme seeding error:', seedErr);
        });
      }
    });
    return unsub;
  }, []);

  const loginWithGoogle = async () => {
    setAuthError(null);
    setLoading(true);
    try {
      const verified = await signInWithGoogle();
      setAdmin(verified);
      await seedDefaultSchemesIfNeeded(verified.uid);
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
      await logoutAdmin();
      setAdmin(null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        admin,
        loading,
        authError,
        loginWithGoogle,
        logout,
        clearError: () => setAuthError(null),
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


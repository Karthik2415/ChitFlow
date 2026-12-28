import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, googleProvider, isFirebaseConfigured } from '../config/firebase';
import type { AdminUser } from '../types/chit';

export class UnauthorizedAdminError extends Error {
  constructor(message = 'Access denied. Your Google account is not authorized as a CHITFLOW administrator.') {
    super(message);
    this.name = 'UnauthorizedAdminError';
  }
}

function getAllowlistedEmails(): string[] {
  const raw = import.meta.env.VITE_ADMIN_EMAILS ?? '';
  return raw
    .split(',')
    .map((e: string) => e.trim().toLowerCase())
    .filter(Boolean);
}

export async function verifyAdminAccess(user: User): Promise<AdminUser> {
  if (!db) {
    throw new Error('Firebase Firestore is not configured.');
  }

  const email = (user.email ?? '').toLowerCase();
  const tokenResult = await user.getIdTokenResult(true);
  const hasAdminClaim = tokenResult.claims.admin === true;

  const adminRef = doc(db, 'admins', user.uid);
  let adminSnap;
  try {
    adminSnap = await getDoc(adminRef);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Firestore denied reading admins/${user.uid} (${msg}). Ensure firestore.rules is deployed to your Firebase project.`
    );
  }

  const allowlistedEmails = getAllowlistedEmails();
  const isEmailAllowlisted = Boolean(email && allowlistedEmails.includes(email));

  if (adminSnap.exists()) {
    const data = adminSnap.data();
    if (data.active !== true) {
      throw new UnauthorizedAdminError(
        `Admin document admins/${user.uid} exists, but "active" is not boolean true.`
      );
    }
    return {
      uid: user.uid,
      email: user.email ?? '',
      displayName: user.displayName ?? data.displayName ?? 'Administrator',
      photoURL: user.photoURL ?? data.photoURL ?? null,
      role: data.role === 'super_admin' ? 'super_admin' : 'admin',
    };
  }

  if (hasAdminClaim) {
    return {
      uid: user.uid,
      email: user.email ?? '',
      displayName: user.displayName ?? 'Administrator',
      photoURL: user.photoURL ?? null,
      role: 'admin',
    };
  }

  if (isEmailAllowlisted) {
    try {
      await setDoc(adminRef, {
        uid: user.uid,
        email: user.email ?? '',
        displayName: user.displayName ?? 'Administrator',
        photoURL: user.photoURL ?? null,
        role: 'admin',
        active: true,
        createdAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      });
      return {
        uid: user.uid,
        email: user.email ?? '',
        displayName: user.displayName ?? 'Administrator',
        photoURL: user.photoURL ?? null,
        role: 'admin',
      };
    } catch {
      throw new UnauthorizedAdminError(
        `Document admins/${user.uid} was not found in Firestore (signed in as ${user.email}). Create collection "admins" with Document ID "${user.uid}" and boolean field active: true.`
      );
    }
  }

  throw new UnauthorizedAdminError();
}

export async function signInWithGoogle(): Promise<AdminUser> {
  if (!isFirebaseConfigured || !auth) {
    throw new Error(
      'Firebase is not configured. Please add your VITE_FIREBASE_* keys to .env.'
    );
  }
  const result = await signInWithPopup(auth, googleProvider);
  try {
    return await verifyAdminAccess(result.user);
  } catch (err) {
    await signOut(auth);
    throw err;
  }
}

export async function logoutAdmin(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
}

export function subscribeAuthState(
  onAuthenticated: (admin: AdminUser | null, error?: string) => void
): () => void {
  if (!isFirebaseConfigured || !auth) {
    onAuthenticated(null);
    return () => {};
  }

  return onAuthStateChanged(auth, async (user) => {
    if (!user) {
      onAuthenticated(null);
      return;
    }
    try {
      const admin = await verifyAdminAccess(user);
      onAuthenticated(admin);
    } catch (err) {
      await signOut(auth!);
      const msg =
        err instanceof Error ? err.message : 'Unauthorized administrator access.';
      onAuthenticated(null, msg);
    }
  });
}


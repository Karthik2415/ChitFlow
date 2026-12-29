import {
  doc,
  getDoc,
  deleteDoc,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { db } from '../config/firebase';

export async function hashAppPassword(uid: string, password: string): Promise<string> {
  const data = new TextEncoder().encode(`chitflow:${uid}:${password}`);
  const buffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function getLockDocRef(uid: string) {
  if (!db) throw new Error('Firestore not initialized');
  return doc(db, 'admins', uid, 'security', 'appLock');
}

export async function getAppLockStatus(uid: string): Promise<{
  enabled: boolean;
  passwordHash: string | null;
}> {
  if (!db) return { enabled: false, passwordHash: null };
  const snap = await getDoc(getLockDocRef(uid));
  if (!snap.exists()) {
    return { enabled: false, passwordHash: null };
  }
  const data = snap.data();
  const hash = typeof data.passwordHash === 'string' ? data.passwordHash : null;
  return {
    enabled: Boolean(data.enabled && hash),
    passwordHash: hash,
  };
}

export async function setAppPassword(uid: string, newPassword: string): Promise<string> {
  if (newPassword.length < 4) {
    throw new Error('Password must be at least 4 characters.');
  }
  const passwordHash = await hashAppPassword(uid, newPassword);
  await setDoc(getLockDocRef(uid), {
    enabled: true,
    passwordHash,
    updatedAt: serverTimestamp(),
  });
  return passwordHash;
}

export async function verifyAppPassword(
  uid: string,
  candidatePassword: string,
  storedHash: string
): Promise<boolean> {
  const hash = await hashAppPassword(uid, candidatePassword);
  return hash === storedHash;
}

export async function removeAppPassword(uid: string): Promise<void> {
  await deleteDoc(getLockDocRef(uid));
}


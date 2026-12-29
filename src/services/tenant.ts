import { collection, doc, type CollectionReference, type DocumentReference } from 'firebase/firestore';
import { auth, db } from '../config/firebase';

export function getActiveAdminUid(explicitUid?: string): string {
  const uid = explicitUid ?? auth?.currentUser?.uid;
  if (!uid) {
    throw new Error('No authenticated administrator session.');
  }
  return uid;
}

export function adminCollection(path: string, ...segments: string[]): CollectionReference {
  if (!db) throw new Error('Firestore not initialized');
  const uid = getActiveAdminUid();
  return collection(db, 'admins', uid, path, ...segments);
}

export function adminDoc(path: string, ...segments: string[]): DocumentReference {
  if (!db) throw new Error('Firestore not initialized');
  const uid = getActiveAdminUid();
  return doc(db, 'admins', uid, path, ...segments);
}


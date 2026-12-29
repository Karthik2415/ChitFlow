import {
  addDoc,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import type { AppNotification, TransactionType } from '../types/chit';
import { adminCollection, adminDoc } from './tenant';

export interface CreateAuditInput {
  transactionType: TransactionType;
  schemeId: string;
  schemeName?: string;
  batchId: string;
  batchNumber?: number;
  memberId?: string;
  memberName?: string;
  monthNumber?: number;
  amount?: number;
  previousValue?: string;
  newValue?: string;
  remarks: string;
  adminUid: string;
  adminEmail?: string;
}

export async function createAuditLog(input: CreateAuditInput): Promise<string> {
  if (!db) throw new Error('Firestore not initialized');
  const ref = await addDoc(adminCollection('auditLogs'), {
    ...input,
    timestamp: serverTimestamp(),
  });
  return ref.id;
}

export interface CreateNotificationInput {
  title: string;
  message: string;
  category: AppNotification['category'];
  schemeId?: string;
  batchId?: string;
  memberId?: string;
}

export async function createNotification(
  input: CreateNotificationInput
): Promise<string> {
  if (!db) throw new Error('Firestore not initialized');
  const ref = await addDoc(adminCollection('notifications'), {
    ...input,
    read: false,
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  if (!db) return;
  await updateDoc(adminDoc('notifications', notificationId), { read: true });
}

export async function markAllNotificationsRead(ids: string[]): Promise<void> {
  if (!db || ids.length === 0) return;
  const batch = writeBatch(db);
  for (const id of ids) {
    batch.update(adminDoc('notifications', id), { read: true });
  }
  await batch.commit();
}

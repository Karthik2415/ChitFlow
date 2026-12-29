import {
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  increment,
  limit,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import {
  DEFAULT_CHIT_SCHEMES,
  MEMBERS_PER_BATCH,
  MONTHS_PER_CYCLE,
  buildProportionalSchedule,
  getTotalBatchExpectedAllMonths,
} from '../config/chitFinancialConfig';
import type {
  AppNotification,
  AuditLogEvent,
  ChitBatch,
  ChitMember,
  ChitScheme,
  DistributionRecord,
  DistributionRequestRecord,
  MemberMonthlySummary,
  PaymentRecord,
} from '../types/chit';
import { normalizeIndianMobile, toDateObject } from '../utils/format';
import { adminCollection, adminDoc } from './tenant';

export async function seedDefaultSchemesIfNeeded(adminUid: string): Promise<void> {
  if (!db) return;

  for (const tpl of DEFAULT_CHIT_SCHEMES) {
    const schemeRef = doc(db, 'admins', adminUid, 'chitSchemes', tpl.id);
    const configRef = doc(
      db,
      'admins',
      adminUid,
      'chitSchemes',
      tpl.id,
      'financialConfigurations',
      tpl.versionId
    );

    await runTransaction(db, async (tx) => {
      const snap = await tx.get(schemeRef);
      if (snap.exists()) return;

      tx.set(schemeRef, {
        id: tpl.id,
        name: tpl.name,
        chitValue: tpl.chitValue,
        totalMonths: MONTHS_PER_CYCLE,
        membersPerBatch: MEMBERS_PER_BATCH,
        activeConfigVersion: tpl.versionId,
        financialSchedule: tpl.schedule,
        isDefault: true,
        totalBatches: 0,
        activeBatches: 0,
        completedBatches: 0,
        totalMembers: 0,
        totalCollected: 0,
        pendingPayments: 0,
        createdBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(configRef, {
        versionId: tpl.versionId,
        chitValue: tpl.chitValue,
        totalMonths: MONTHS_PER_CYCLE,
        membersCount: MEMBERS_PER_BATCH,
        months: tpl.schedule,
        createdAt: serverTimestamp(),
        createdBy: adminUid,
      });
    });
  }
}

export async function createCustomScheme(
  name: string,
  chitValue: number,
  adminUid: string
): Promise<string> {
  if (!db) throw new Error('Firestore not initialized');
  const cleanName = name.trim();
  if (!cleanName) throw new Error('Scheme name is required.');
  if (!Number.isInteger(chitValue) || chitValue < 1000) {
    throw new Error('Chit value must be an integer of at least ₹1,000.');
  }

  const schemeId = `chit-${chitValue}-${Date.now()}`;
  const schedule = buildProportionalSchedule(chitValue);
  const versionId = 'v1';

  const batch = writeBatch(db);
  batch.set(doc(db, 'admins', adminUid, 'chitSchemes', schemeId), {
    id: schemeId,
    name: cleanName,
    chitValue,
    totalMonths: MONTHS_PER_CYCLE,
    membersPerBatch: MEMBERS_PER_BATCH,
    activeConfigVersion: versionId,
    financialSchedule: schedule,
    isDefault: false,
    totalBatches: 0,
    activeBatches: 0,
    completedBatches: 0,
    totalMembers: 0,
    totalCollected: 0,
    pendingPayments: 0,
    createdBy: adminUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(
    doc(db, 'admins', adminUid, 'chitSchemes', schemeId, 'financialConfigurations', versionId),
    {
      versionId,
      chitValue,
      totalMonths: MONTHS_PER_CYCLE,
      membersCount: MEMBERS_PER_BATCH,
      months: schedule,
      createdAt: serverTimestamp(),
      createdBy: adminUid,
    }
  );

  await batch.commit();
  return schemeId;
}

export function subscribeSchemes(
  onData: (schemes: ChitScheme[]) => void,
  onError?: (err: Error) => void
): () => void {
  if (!db) return () => {};
  const q = query(adminCollection('chitSchemes'));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as ChitScheme);
      items.sort((a, b) => b.chitValue - a.chitValue);
      onData(items);
    },
    (err) => onError?.(err)
  );
}

/**
 * Subscribes to all batches belonging strictly to the signed-in admin
 * by listening to each scheme's batches subcollection under admins/{uid}/chitSchemes.
 */
export function subscribeAllBatches(
  onData: (batches: ChitBatch[]) => void,
  onError?: (err: Error) => void
): () => void {
  if (!db) return () => {};
  const batchUnsubs = new Map<string, () => void>();
  const batchesByScheme = new Map<string, ChitBatch[]>();

  const emitAll = () => {
    const merged: ChitBatch[] = [];
    for (const list of batchesByScheme.values()) {
      merged.push(...list);
    }
    merged.sort((a, b) => b.batchNumber - a.batchNumber);
    onData(merged);
  };

  const schemesUnsub = onSnapshot(
    adminCollection('chitSchemes'),
    (schemesSnap) => {
      const activeIds = new Set(schemesSnap.docs.map((d) => d.id));

      // Remove unsubscribed schemes
      for (const [sid, unsub] of batchUnsubs.entries()) {
        if (!activeIds.has(sid)) {
          unsub();
          batchUnsubs.delete(sid);
          batchesByScheme.delete(sid);
        }
      }

      if (schemesSnap.empty) {
        emitAll();
        return;
      }

      let pendingInitial = 0;
      for (const sDoc of schemesSnap.docs) {
        const sid = sDoc.id;
        if (!batchUnsubs.has(sid)) {
          pendingInitial++;
          const unsub = onSnapshot(
            adminCollection('chitSchemes', sid, 'batches'),
            (bSnap) => {
              batchesByScheme.set(
                sid,
                bSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as ChitBatch)
              );
              emitAll();
            },
            (err) => onError?.(err)
          );
          batchUnsubs.set(sid, unsub);
        }
      }

      if (pendingInitial === 0) {
        emitAll();
      }
    },
    (err) => onError?.(err)
  );

  return () => {
    schemesUnsub();
    for (const unsub of batchUnsubs.values()) {
      unsub();
    }
    batchUnsubs.clear();
  };
}

export function subscribeSchemeBatches(
  schemeId: string,
  onData: (batches: ChitBatch[]) => void,
  onError?: (err: Error) => void
): () => void {
  if (!db || !schemeId) return () => {};
  const q = query(adminCollection('chitSchemes', schemeId, 'batches'));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as ChitBatch);
      items.sort((a, b) => a.batchNumber - b.batchNumber);
      onData(items);
    },
    (err) => onError?.(err)
  );
}

export function subscribeBatch(
  schemeId: string,
  batchId: string,
  onData: (batch: ChitBatch | null) => void,
  onError?: (err: Error) => void
): () => void {
  if (!db || !schemeId || !batchId) return () => {};
  return onSnapshot(
    adminDoc('chitSchemes', schemeId, 'batches', batchId),
    (snap) => {
      onData(snap.exists() ? ({ id: snap.id, ...snap.data() } as ChitBatch) : null);
    },
    (err) => onError?.(err)
  );
}

export function subscribeBatchMembers(
  schemeId: string,
  batchId: string,
  onData: (members: ChitMember[]) => void,
  onError?: (err: Error) => void
): () => void {
  if (!db || !schemeId || !batchId) return () => {};
  const q = query(adminCollection('chitSchemes', schemeId, 'batches', batchId, 'members'));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as ChitMember);
      items.sort((a, b) => a.slotNumber - b.slotNumber);
      onData(items);
    },
    (err) => onError?.(err)
  );
}

export function subscribeMember(
  schemeId: string,
  batchId: string,
  memberId: string,
  onData: (member: ChitMember | null) => void,
  onError?: (err: Error) => void
): () => void {
  if (!db || !schemeId || !batchId || !memberId) return () => {};
  return onSnapshot(
    adminDoc('chitSchemes', schemeId, 'batches', batchId, 'members', memberId),
    (snap) => {
      onData(snap.exists() ? ({ id: snap.id, ...snap.data() } as ChitMember) : null);
    },
    (err) => onError?.(err)
  );
}

export function subscribeMemberPayments(
  schemeId: string,
  batchId: string,
  memberId: string,
  onData: (records: PaymentRecord[]) => void
): () => void {
  if (!db || !schemeId || !batchId || !memberId) return () => {};
  const q = adminCollection(
    'chitSchemes',
    schemeId,
    'batches',
    batchId,
    'members',
    memberId,
    'payments'
  );
  return onSnapshot(q, (snap) => {
    const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as PaymentRecord);
    items.sort((a, b) => {
      const ta = toDateObject(a.createdAt ?? a.createdAtMs)?.getTime() ?? 0;
      const tb = toDateObject(b.createdAt ?? b.createdAtMs)?.getTime() ?? 0;
      return tb - ta;
    });
    onData(items);
  });
}

export function subscribeMemberDistributionRequests(
  schemeId: string,
  batchId: string,
  memberId: string,
  onData: (records: DistributionRequestRecord[]) => void
): () => void {
  if (!db || !schemeId || !batchId || !memberId) return () => {};
  const q = adminCollection(
    'chitSchemes',
    schemeId,
    'batches',
    batchId,
    'members',
    memberId,
    'distributionRequests'
  );
  return onSnapshot(q, (snap) => {
    const items = snap.docs.map(
      (d) => ({ id: d.id, ...d.data() }) as DistributionRequestRecord
    );
    items.sort((a, b) => {
      const ta = toDateObject(a.requestedAt ?? a.requestedAtMs)?.getTime() ?? 0;
      const tb = toDateObject(b.requestedAt ?? b.requestedAtMs)?.getTime() ?? 0;
      return tb - ta;
    });
    onData(items);
  });
}

export function subscribeMemberDistributions(
  schemeId: string,
  batchId: string,
  memberId: string,
  onData: (records: DistributionRecord[]) => void
): () => void {
  if (!db || !schemeId || !batchId || !memberId) return () => {};
  const q = adminCollection(
    'chitSchemes',
    schemeId,
    'batches',
    batchId,
    'members',
    memberId,
    'distributions'
  );
  return onSnapshot(q, (snap) => {
    const items = snap.docs.map(
      (d) => ({ id: d.id, ...d.data() }) as DistributionRecord
    );
    items.sort((a, b) => {
      const ta = toDateObject(a.distributedAt ?? a.distributedAtMs)?.getTime() ?? 0;
      const tb = toDateObject(b.distributedAt ?? b.distributedAtMs)?.getTime() ?? 0;
      return tb - ta;
    });
    onData(items);
  });
}

export function subscribeCompletedChits(
  onData: (batches: ChitBatch[]) => void,
  onError?: (err: Error) => void
): () => void {
  if (!db) return () => {};
  const q = query(adminCollection('completedChits'));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as ChitBatch);
      items.sort((a, b) => b.batchNumber - a.batchNumber);
      onData(items);
    },
    (err) => onError?.(err)
  );
}

export function subscribeAuditLogs(
  onData: (logs: AuditLogEvent[]) => void,
  onError?: (err: Error) => void
): () => void {
  if (!db) return () => {};
  const q = query(
    adminCollection('auditLogs'),
    orderBy('timestamp', 'desc'),
    limit(500)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as AuditLogEvent));
    },
    (err) => onError?.(err)
  );
}

export function subscribeNotifications(
  onData: (items: AppNotification[]) => void
): () => void {
  if (!db) return () => {};
  const q = query(
    adminCollection('notifications'),
    orderBy('createdAt', 'desc'),
    limit(60)
  );
  return onSnapshot(q, (snap) => {
    onData(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as AppNotification));
  });
}

export async function getNextBatchNumber(schemeId: string): Promise<number> {
  if (!db) throw new Error('Firestore not initialized');
  const snap = await getDocs(adminCollection('chitSchemes', schemeId, 'batches'));
  if (snap.empty) return 1;
  let maxNum = 0;
  snap.docs.forEach((d) => {
    const num = Number(d.data().batchNumber ?? 0);
    if (num > maxNum) maxNum = num;
  });
  return maxNum + 1;
}

export interface NewMemberInput {
  fullName: string;
  mobileNumber: string;
}

export async function createAndActivateBatch(params: {
  scheme: ChitScheme;
  batchCode: string;
  startDate: string;
  members: NewMemberInput[];
  adminUid: string;
  adminEmail: string;
}): Promise<{ batchId: string; status: 'Active' | 'Draft' }> {
  if (!db) throw new Error('Firestore not initialized');
  const { scheme, startDate, members, adminUid, adminEmail } = params;
  const cleanCode = params.batchCode.trim().toUpperCase();

  if (!cleanCode) {
    throw new Error('Unique batch code is required.');
  }
  if (!/^[A-Z]{3}\d{4,6}$/.test(cleanCode)) {
    throw new Error('Batch code must follow format like JAN26101 (3-letter month + year + scheme digit + seq).');
  }

  const existingSnap = await getDocs(
    adminCollection('chitSchemes', scheme.id, 'batches')
  );
  const duplicate = existingSnap.docs.some(
    (d) => String(d.data().batchCode ?? '').toUpperCase() === cleanCode
  );
  if (duplicate) {
    throw new Error(`Batch code "${cleanCode}" already exists in ${scheme.name}. Choose a unique sequence number.`);
  }

  if (members.length < 1 || members.length > MEMBERS_PER_BATCH) {
    throw new Error(`Add between 1 and ${MEMBERS_PER_BATCH} members.`);
  }
  const isFullBatch = members.length === MEMBERS_PER_BATCH;
  if (isFullBatch && !startDate.trim()) {
    throw new Error('Batch start date is required when all 10 members are added.');
  }

  const normalizedMobiles = members.map((m) => normalizeIndianMobile(m.mobileNumber));
  const uniqueMobiles = new Set(normalizedMobiles);
  if (uniqueMobiles.size !== members.length) {
    throw new Error('Duplicate mobile numbers are not allowed within the same batch.');
  }

  const status: 'Active' | 'Draft' = isFullBatch ? 'Active' : 'Draft';
  const batchNumber = await getNextBatchNumber(scheme.id);
  const batchId = cleanCode;
  const totalExpectedAllMonths = getTotalBatchExpectedAllMonths(
    scheme.financialSchedule,
    MEMBERS_PER_BATCH
  );
  const nowMs = Date.now();

  const wb = writeBatch(db);
  const batchRef = adminDoc('chitSchemes', scheme.id, 'batches', batchId);

  wb.set(batchRef, {
    id: batchId,
    schemeId: scheme.id,
    schemeName: scheme.name,
    chitValue: scheme.chitValue,
    batchNumber,
    batchCode: cleanCode,
    status,
    startDate: startDate.trim(),
    currentMonth: 1,
    configVersionId: scheme.activeConfigVersion,
    financialSchedule: scheme.financialSchedule,
    membersCount: members.length,
    totalExpectedAllMonths,
    totalCollected: 0,
    totalDistributed: 0,
    ...(isFullBatch ? { activatedAt: serverTimestamp() } : {}),
    createdBy: adminUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  members.forEach((m, index) => {
    const slotNumber = index + 1;
    const memberId = `member-${slotNumber}`;
    const mobile = normalizedMobiles[index];

    const monthlyPayments: Record<number, MemberMonthlySummary> = {};
    for (const row of scheme.financialSchedule) {
      monthlyPayments[row.month] = {
        month: row.month,
        expectedAmount: row.collectionPerMember,
        paidAmount: 0,
        outstandingAmount: row.collectionPerMember,
        status: 'Not Paid',
      };
    }

    const memberRef = adminDoc(
      'chitSchemes',
      scheme.id,
      'batches',
      batchId,
      'members',
      memberId
    );
    wb.set(memberRef, {
      id: memberId,
      schemeId: scheme.id,
      batchId,
      slotNumber,
      fullName: m.fullName.trim(),
      mobileNumber: mobile,
      registrationDate: serverTimestamp(),
      registrationDateMs: nowMs,
      monthlyPayments,
      totalPaid: 0,
      distributionStatus: 'None',
      requestedMonth: null,
      distributionMonth: null,
      referenceDistributionAmount: null,
      actualDistributionAmount: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const regAuditRef = doc(adminCollection('auditLogs'));
    wb.set(regAuditRef, {
      transactionType: 'MEMBER_REGISTRATION',
      schemeId: scheme.id,
      schemeName: scheme.name,
      batchId,
      batchNumber,
      batchCode: cleanCode,
      memberId,
      memberName: m.fullName.trim(),
      remarks: `Registered slot #${slotNumber} (${mobile})`,
      adminUid,
      adminEmail,
      timestamp: serverTimestamp(),
    });
  });

  wb.update(adminDoc('chitSchemes', scheme.id), {
    totalBatches: increment(1),
    ...(isFullBatch ? { activeBatches: increment(1) } : {}),
    totalMembers: increment(members.length),
    pendingPayments: increment(members.length),
    updatedAt: serverTimestamp(),
  });

  wb.set(doc(adminCollection('auditLogs')), {
    transactionType: 'BATCH_CREATION',
    schemeId: scheme.id,
    schemeName: scheme.name,
    batchId,
    batchNumber,
    batchCode: cleanCode,
    remarks: `Created ${status} batch ${cleanCode} for ${scheme.name} with ${members.length} member(s)`,
    adminUid,
    adminEmail,
    timestamp: serverTimestamp(),
  });

  if (isFullBatch) {
    wb.set(doc(adminCollection('auditLogs')), {
      transactionType: 'BATCH_ACTIVATION',
      schemeId: scheme.id,
      schemeName: scheme.name,
      batchId,
      batchNumber,
      batchCode: cleanCode,
      remarks: `Activated batch ${cleanCode} starting ${startDate} with ${MEMBERS_PER_BATCH} members`,
      adminUid,
      adminEmail,
      timestamp: serverTimestamp(),
    });
  }

  await wb.commit();
  return { batchId, status };
}

export async function updateBatchCurrentMonth(
  schemeId: string,
  batchId: string,
  month: number
): Promise<void> {
  if (!db) return;
  if (month < 1 || month > MONTHS_PER_CYCLE) return;
  await updateDoc(adminDoc('chitSchemes', schemeId, 'batches', batchId), {
    currentMonth: month,
    updatedAt: serverTimestamp(),
  });
}

export async function updateMemberInfo(params: {
  schemeId: string;
  schemeName: string;
  batchId: string;
  batchNumber: number;
  memberId: string;
  fullName: string;
  mobileNumber: string;
  previousName: string;
  previousMobile: string;
  adminUid: string;
  adminEmail: string;
}): Promise<void> {
  if (!db) throw new Error('Firestore not initialized');
  const mobile = normalizeIndianMobile(params.mobileNumber);
  const memberRef = adminDoc(
    'chitSchemes',
    params.schemeId,
    'batches',
    params.batchId,
    'members',
    params.memberId
  );

  const wb = writeBatch(db);
  wb.update(memberRef, {
    fullName: params.fullName.trim(),
    mobileNumber: mobile,
    updatedAt: serverTimestamp(),
  });
  wb.set(doc(adminCollection('auditLogs')), {
    transactionType: 'MEMBER_UPDATE',
    schemeId: params.schemeId,
    schemeName: params.schemeName,
    batchId: params.batchId,
    batchNumber: params.batchNumber,
    memberId: params.memberId,
    memberName: params.fullName.trim(),
    previousValue: `${params.previousName} (${params.previousMobile})`,
    newValue: `${params.fullName.trim()} (${mobile})`,
    remarks: 'Updated member details',
    adminUid: params.adminUid,
    adminEmail: params.adminEmail,
    timestamp: serverTimestamp(),
  });
  await wb.commit();
}

export async function completeBatch(params: {
  schemeId: string;
  batchId: string;
  remarks: string;
  adminUid: string;
  adminEmail: string;
}): Promise<void> {
  if (!db) throw new Error('Firestore not initialized');
  const { schemeId, batchId, remarks, adminUid, adminEmail } = params;
  if (!remarks.trim()) {
    throw new Error('Completion confirmation remarks are required.');
  }

  const batchRef = adminDoc('chitSchemes', schemeId, 'batches', batchId);
  const schemeRef = adminDoc('chitSchemes', schemeId);
  const completedRef = adminDoc('completedChits', batchId);

  const membersSnap = await getDocs(
    adminCollection('chitSchemes', schemeId, 'batches', batchId, 'members')
  );
  const membersData = membersSnap.docs.map((d) => d.data() as ChitMember);

  await runTransaction(db, async (tx) => {
    const batchSnap = await tx.get(batchRef);
    if (!batchSnap.exists()) throw new Error('Batch not found.');
    const batchData = batchSnap.data() as ChitBatch;
    if (batchData.status === 'Completed') {
      throw new Error('Batch is already completed.');
    }

    tx.update(batchRef, {
      status: 'Completed',
      completedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    tx.update(schemeRef, {
      activeBatches: increment(-1),
      completedBatches: increment(1),
      updatedAt: serverTimestamp(),
    });

    tx.set(completedRef, {
      ...batchData,
      id: batchId,
      status: 'Completed',
      completedAt: serverTimestamp(),
      completedBy: adminUid,
      completionRemarks: remarks.trim(),
      membersSnapshot: membersData,
    });

    tx.set(doc(adminCollection('auditLogs')), {
      transactionType: 'BATCH_COMPLETION',
      schemeId,
      schemeName: batchData.schemeName,
      batchId,
      batchNumber: batchData.batchNumber,
      batchCode: batchData.batchCode ?? batchId,
      amount: batchData.totalCollected,
      previousValue: batchData.status,
      newValue: 'Completed',
      remarks: remarks.trim(),
      adminUid,
      adminEmail,
      timestamp: serverTimestamp(),
    });

    tx.set(doc(adminCollection('notifications')), {
      title: `${batchData.batchCode ?? `Batch #${batchData.batchNumber}`} Completed`,
      message: `${batchData.schemeName} ${batchData.batchCode ?? `Batch #${batchData.batchNumber}`} has been marked completed and archived.`,
      category: 'COMPLETED_BATCH',
      schemeId,
      batchId,
      read: false,
      createdAt: serverTimestamp(),
    });
  });
}

export async function getAllPaymentsForBatch(
  schemeId: string,
  batchId: string
): Promise<PaymentRecord[]> {
  if (!db) return [];
  const membersSnap = await getDocs(
    adminCollection('chitSchemes', schemeId, 'batches', batchId, 'members')
  );
  const all: PaymentRecord[] = [];
  for (const mDoc of membersSnap.docs) {
    const pSnap = await getDocs(
      adminCollection('chitSchemes', schemeId, 'batches', batchId, 'members', mDoc.id, 'payments')
    );
    pSnap.docs.forEach((p) => all.push({ id: p.id, ...p.data() } as PaymentRecord));
  }
  return all;
}

export async function ensureAdminDocExists(uid: string, email: string, name: string) {
  if (!db) return;
  await setDoc(
    doc(db, 'admins', uid),
    { uid, email, displayName: name, active: true, lastLoginAt: serverTimestamp() },
    { merge: true }
  );
}

/**
 * Fetches all members belonging strictly to the signed-in admin.
 */
export async function fetchActiveBatchMembersSummary(): Promise<ChitMember[]> {
  if (!db) return [];
  const all: ChitMember[] = [];
  const schemesSnap = await getDocs(adminCollection('chitSchemes'));
  for (const sDoc of schemesSnap.docs) {
    const batchesSnap = await getDocs(adminCollection('chitSchemes', sDoc.id, 'batches'));
    for (const bDoc of batchesSnap.docs) {
      const mSnap = await getDocs(
        adminCollection('chitSchemes', sDoc.id, 'batches', bDoc.id, 'members')
      );
      mSnap.docs.forEach((d) => all.push({ id: d.id, ...d.data() } as ChitMember));
    }
  }
  return all;
}

export async function queryRecentAuditLogsByBatch(batchId: string): Promise<AuditLogEvent[]> {
  if (!db) return [];
  const q = query(adminCollection('auditLogs'), where('batchId', '==', batchId));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as AuditLogEvent);
}

export async function deleteChitBatch(params: {
  schemeId: string;
  schemeName: string;
  batchId: string;
  batchLabel: string;
  reason?: string;
  adminUid: string;
  adminEmail: string;
}): Promise<void> {
  if (!db) throw new Error('Firestore not initialized');
  const { schemeId, schemeName, batchId, batchLabel, reason, adminUid, adminEmail } = params;

  const batchRef = adminDoc('chitSchemes', schemeId, 'batches', batchId);
  const batchSnap = await getDoc(batchRef);
  if (!batchSnap.exists()) {
    throw new Error('Batch not found.');
  }
  const batchData = batchSnap.data() as ChitBatch;
  if (batchData.status === 'Completed') {
    throw new Error('Completed batches are read-only and cannot be deleted.');
  }

  const membersSnap = await getDocs(
    adminCollection('chitSchemes', schemeId, 'batches', batchId, 'members')
  );

  const refsToDelete = [];
  for (const mDoc of membersSnap.docs) {
    for (const sub of ['payments', 'distributionRequests', 'distributions'] as const) {
      const subSnap = await getDocs(
        adminCollection('chitSchemes', schemeId, 'batches', batchId, 'members', mDoc.id, sub)
      );
      subSnap.docs.forEach((d) => refsToDelete.push(d.ref));
    }
    refsToDelete.push(mDoc.ref);
  }
  refsToDelete.push(batchRef);

  const CHUNK_SIZE = 450;
  for (let i = 0; i < refsToDelete.length; i += CHUNK_SIZE) {
    const wb = writeBatch(db);
    const slice = refsToDelete.slice(i, i + CHUNK_SIZE);
    for (const ref of slice) {
      wb.delete(ref);
    }
    await wb.commit();
  }

  const metaBatch = writeBatch(db);
  metaBatch.update(adminDoc('chitSchemes', schemeId), {
    totalBatches: increment(-1),
    ...(batchData.status === 'Active' ? { activeBatches: increment(-1) } : {}),
    totalMembers: increment(-(batchData.membersCount || membersSnap.size)),
    totalCollected: increment(-(batchData.totalCollected || 0)),
    updatedAt: serverTimestamp(),
  });
  metaBatch.set(doc(adminCollection('auditLogs')), {
    transactionType: 'BATCH_DELETION',
    schemeId,
    schemeName,
    batchId,
    batchNumber: batchData.batchNumber,
    batchCode: batchData.batchCode ?? batchLabel,
    amount: batchData.totalCollected || 0,
    remarks: reason?.trim() || `Deleted batch ${batchLabel} (${batchData.status})`,
    adminUid,
    adminEmail,
    timestamp: serverTimestamp(),
  });
  await metaBatch.commit();
}

import {
  doc,
  getDocs,
  increment,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import type { ChitBatch, ChitMember } from '../types/chit';
import { adminCollection, adminDoc } from './tenant';

export async function requestChitPayment(params: {
  schemeId: string;
  schemeName: string;
  batchId: string;
  batchNumber: number;
  memberId: string;
  monthNumber: number;
  remarks?: string;
  adminUid: string;
  adminEmail: string;
}): Promise<void> {
  if (!db) throw new Error('Firestore not initialized');
  const {
    schemeId,
    schemeName,
    batchId,
    batchNumber,
    memberId,
    monthNumber,
    remarks,
    adminUid,
    adminEmail,
  } = params;

  const memberRef = adminDoc(
    'chitSchemes',
    schemeId,
    'batches',
    batchId,
    'members',
    memberId
  );
  const batchRef = adminDoc('chitSchemes', schemeId, 'batches', batchId);
  const reqRef = doc(
    adminCollection(
      'chitSchemes',
      schemeId,
      'batches',
      batchId,
      'members',
      memberId,
      'distributionRequests'
    )
  );

  await runTransaction(db, async (tx) => {
    const [memberSnap, batchSnap] = await Promise.all([
      tx.get(memberRef),
      tx.get(batchRef),
    ]);
    if (!memberSnap.exists()) throw new Error('Member not found.');
    if (!batchSnap.exists()) throw new Error('Batch not found.');

    const batchData = batchSnap.data() as ChitBatch;
    if (batchData.status === 'Completed') {
      throw new Error('Completed batches are read-only.');
    }

    const memberData = memberSnap.data() as ChitMember;
    if (memberData.distributionStatus === 'Chit Done') {
      throw new Error('Chit has already been distributed to this member.');
    }
    if (memberData.distributionStatus === 'Asked for Payment') {
      throw new Error(
        `Member already has an active request in Month ${memberData.requestedMonth}.`
      );
    }

    const nowMs = Date.now();
    tx.set(reqRef, {
      id: reqRef.id,
      schemeId,
      batchId,
      memberId,
      memberName: memberData.fullName,
      requestedMonth: monthNumber,
      status: 'Active',
      remarks: remarks?.trim() || `Requested chit payment in Month ${monthNumber}`,
      adminUid,
      requestedAt: serverTimestamp(),
      requestedAtMs: nowMs,
    });

    tx.update(memberRef, {
      distributionStatus: 'Asked for Payment',
      requestedMonth: monthNumber,
      requestTimestamp: serverTimestamp(),
      requestTimestampMs: nowMs,
      updatedAt: serverTimestamp(),
    });

    tx.set(doc(adminCollection('auditLogs')), {
      transactionType: 'ASKED_FOR_PAYMENT',
      schemeId,
      schemeName,
      batchId,
      batchNumber,
      memberId,
      memberName: memberData.fullName,
      monthNumber,
      previousValue: memberData.distributionStatus,
      newValue: `Asked for Payment (Month ${monthNumber})`,
      remarks: remarks?.trim() || `Requested chit payout in Month ${monthNumber}`,
      adminUid,
      adminEmail,
      timestamp: serverTimestamp(),
    });

    tx.set(doc(adminCollection('notifications')), {
      title: 'Asked for Payment',
      message: `${memberData.fullName} requested chit payout in Month ${monthNumber} (${schemeName} Batch #${batchNumber}).`,
      category: 'ASKED_FOR_PAYMENT',
      schemeId,
      batchId,
      memberId,
      read: false,
      createdAt: serverTimestamp(),
    });
  });
}

export async function cancelChitPaymentRequest(params: {
  schemeId: string;
  schemeName: string;
  batchId: string;
  batchNumber: number;
  memberId: string;
  reason: string;
  adminUid: string;
  adminEmail: string;
}): Promise<void> {
  if (!db) throw new Error('Firestore not initialized');
  const {
    schemeId,
    schemeName,
    batchId,
    batchNumber,
    memberId,
    reason,
    adminUid,
    adminEmail,
  } = params;

  if (!reason.trim()) {
    throw new Error('Cancellation reason is required.');
  }

  const memberRef = adminDoc(
    'chitSchemes',
    schemeId,
    'batches',
    batchId,
    'members',
    memberId
  );
  const reqCol = adminCollection(
    'chitSchemes',
    schemeId,
    'batches',
    batchId,
    'members',
    memberId,
    'distributionRequests'
  );
  const activeReqSnap = await getDocs(query(reqCol, where('status', '==', 'Active')));

  await runTransaction(db, async (tx) => {
    const memberSnap = await tx.get(memberRef);
    if (!memberSnap.exists()) throw new Error('Member not found.');
    const memberData = memberSnap.data() as ChitMember;
    if (memberData.distributionStatus !== 'Asked for Payment') {
      throw new Error('No active Asked for Payment request to cancel.');
    }

    const nowMs = Date.now();
    for (const rDoc of activeReqSnap.docs) {
      tx.update(rDoc.ref, {
        status: 'Cancelled',
        cancelledAt: serverTimestamp(),
        cancelledAtMs: nowMs,
        cancelReason: reason.trim(),
      });
    }

    tx.update(memberRef, {
      distributionStatus: 'Cancelled',
      updatedAt: serverTimestamp(),
    });

    tx.set(doc(adminCollection('auditLogs')), {
      transactionType: 'REQUEST_CANCELLATION',
      schemeId,
      schemeName,
      batchId,
      batchNumber,
      memberId,
      memberName: memberData.fullName,
      monthNumber: memberData.requestedMonth ?? undefined,
      previousValue: `Asked for Payment (Month ${memberData.requestedMonth})`,
      newValue: 'Cancelled',
      remarks: reason.trim(),
      adminUid,
      adminEmail,
      timestamp: serverTimestamp(),
    });
  });
}

export async function markChitDone(params: {
  schemeId: string;
  schemeName: string;
  batchId: string;
  batchNumber: number;
  memberId: string;
  distributionMonth: number;
  referenceAmount: number;
  actualAmount: number;
  allowDirectWithoutRequest?: boolean;
  remarks: string;
  adminUid: string;
  adminEmail: string;
}): Promise<void> {
  if (!db) throw new Error('Firestore not initialized');
  const {
    schemeId,
    schemeName,
    batchId,
    batchNumber,
    memberId,
    distributionMonth,
    referenceAmount,
    actualAmount,
    allowDirectWithoutRequest = false,
    remarks,
    adminUid,
    adminEmail,
  } = params;

  if (!Number.isInteger(actualAmount) || actualAmount <= 0) {
    throw new Error('Actual distribution amount must be a positive whole rupee amount.');
  }

  const memberRef = adminDoc(
    'chitSchemes',
    schemeId,
    'batches',
    batchId,
    'members',
    memberId
  );
  const batchRef = adminDoc('chitSchemes', schemeId, 'batches', batchId);
  const distRef = doc(
    adminCollection(
      'chitSchemes',
      schemeId,
      'batches',
      batchId,
      'members',
      memberId,
      'distributions'
    )
  );

  const reqCol = adminCollection(
    'chitSchemes',
    schemeId,
    'batches',
    batchId,
    'members',
    memberId,
    'distributionRequests'
  );
  const activeReqSnap = await getDocs(query(reqCol, where('status', '==', 'Active')));

  await runTransaction(db, async (tx) => {
    const [memberSnap, batchSnap] = await Promise.all([
      tx.get(memberRef),
      tx.get(batchRef),
    ]);
    if (!memberSnap.exists()) throw new Error('Member not found.');
    if (!batchSnap.exists()) throw new Error('Batch not found.');

    const batchData = batchSnap.data() as ChitBatch;
    if (batchData.status === 'Completed') {
      throw new Error('Completed batches are read-only.');
    }

    const memberData = memberSnap.data() as ChitMember;
    if (memberData.distributionStatus === 'Chit Done') {
      throw new Error('Duplicate distribution prevented: Chit Done already recorded.');
    }

    const hasRequest = memberData.distributionStatus === 'Asked for Payment';
    if (!hasRequest && !allowDirectWithoutRequest) {
      throw new Error(
        'Member has not asked for payment. Enable direct distribution with an explanation to proceed.'
      );
    }
    if (!hasRequest && allowDirectWithoutRequest && !remarks.trim()) {
      throw new Error(
        'Explanation is required for direct distribution without a prior request.'
      );
    }

    const preservedRequestedMonth = memberData.requestedMonth ?? null;
    const nowMs = Date.now();

    tx.set(distRef, {
      id: distRef.id,
      schemeId,
      batchId,
      memberId,
      memberName: memberData.fullName,
      requestedMonth: preservedRequestedMonth,
      distributionMonth,
      referenceAmount,
      actualAmount,
      isDirectWithoutRequest: !hasRequest,
      remarks:
        remarks.trim() ||
        `Chit distributed in Month ${distributionMonth}${
          preservedRequestedMonth ? ` (asked in Month ${preservedRequestedMonth})` : ''
        }`,
      adminUid,
      distributedAt: serverTimestamp(),
      distributedAtMs: nowMs,
    });

    for (const rDoc of activeReqSnap.docs) {
      tx.update(rDoc.ref, { status: 'Fulfilled' });
    }

    tx.update(memberRef, {
      distributionStatus: 'Chit Done',
      requestedMonth: preservedRequestedMonth,
      distributionMonth,
      referenceDistributionAmount: referenceAmount,
      actualDistributionAmount: actualAmount,
      distributionTimestamp: serverTimestamp(),
      distributionTimestampMs: nowMs,
      updatedAt: serverTimestamp(),
    });

    tx.update(batchRef, {
      totalDistributed: increment(actualAmount),
      updatedAt: serverTimestamp(),
    });

    tx.set(doc(adminCollection('auditLogs')), {
      transactionType: 'CHIT_DISTRIBUTION',
      schemeId,
      schemeName,
      batchId,
      batchNumber,
      memberId,
      memberName: memberData.fullName,
      monthNumber: distributionMonth,
      amount: actualAmount,
      previousValue: memberData.distributionStatus,
      newValue: `Chit Done (Month ${distributionMonth}, ₹${actualAmount.toLocaleString('en-IN')})`,
      remarks:
        remarks.trim() ||
        `Distributed ₹${actualAmount.toLocaleString('en-IN')} in Month ${distributionMonth}`,
      adminUid,
      adminEmail,
      timestamp: serverTimestamp(),
    });

    tx.set(doc(adminCollection('notifications')), {
      title: 'Chit Distribution Completed',
      message: `${memberData.fullName} received ₹${actualAmount.toLocaleString('en-IN')} in Month ${distributionMonth} (${schemeName} Batch #${batchNumber}).`,
      category: 'COMPLETED_DISTRIBUTION',
      schemeId,
      batchId,
      memberId,
      read: false,
      createdAt: serverTimestamp(),
    });
  });
}


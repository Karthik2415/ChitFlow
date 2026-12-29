import {
  doc,
  getDocs,
  increment,
  runTransaction,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import type { ChitBatch, ChitMember, PaymentStatus } from '../types/chit';
import { adminCollection, adminDoc } from './tenant';

export interface RecordPaymentParams {
  schemeId: string;
  schemeName: string;
  batchId: string;
  batchNumber: number;
  memberId: string;
  monthNumber: number;
  amount: number;
  remarks?: string;
  adminUid: string;
  adminEmail: string;
}

export async function recordMemberPayment(
  params: RecordPaymentParams
): Promise<void> {
  if (!db) throw new Error('Firestore not initialized');
  const {
    schemeId,
    schemeName,
    batchId,
    batchNumber,
    memberId,
    monthNumber,
    amount,
    remarks,
    adminUid,
    adminEmail,
  } = params;

  if (!Number.isInteger(amount) || amount <= 0) {
    throw new Error('Payment amount must be a positive whole rupee amount.');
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
  const schemeRef = adminDoc('chitSchemes', schemeId);
  const paymentRef = doc(
    adminCollection(
      'chitSchemes',
      schemeId,
      'batches',
      batchId,
      'members',
      memberId,
      'payments'
    )
  );

  await runTransaction(db, async (tx) => {
    const [memberSnap, batchSnap] = await Promise.all([
      tx.get(memberRef),
      tx.get(batchRef),
    ]);

    if (!memberSnap.exists()) throw new Error('Member record not found.');
    if (!batchSnap.exists()) throw new Error('Batch record not found.');

    const batchData = batchSnap.data() as ChitBatch;
    if (batchData.status === 'Completed') {
      throw new Error('Completed batches are read-only.');
    }

    const memberData = memberSnap.data() as ChitMember;
    const monthSummary = memberData.monthlyPayments?.[monthNumber];
    if (!monthSummary) {
      throw new Error(`Month ${monthNumber} schedule not initialized.`);
    }

    if (monthSummary.status === 'Paid' || monthSummary.outstandingAmount <= 0) {
      throw new Error(`Month ${monthNumber} is already fully paid.`);
    }

    if (amount > monthSummary.outstandingAmount) {
      throw new Error(
        `Amount exceeds outstanding balance of ₹${monthSummary.outstandingAmount.toLocaleString('en-IN')}.`
      );
    }

    const previousPaidTotal = monthSummary.paidAmount;
    const newPaidTotal = previousPaidTotal + amount;
    const newOutstanding = monthSummary.expectedAmount - newPaidTotal;
    const newStatus: PaymentStatus =
      newOutstanding === 0 ? 'Paid' : 'Partially Paid';
    const isFullInstallmentNow = newStatus === 'Paid';
    const kind =
      previousPaidTotal === 0 && isFullInstallmentNow ? 'FULL' : 'PARTIAL';

    const nowMs = Date.now();
    tx.set(paymentRef, {
      id: paymentRef.id,
      schemeId,
      batchId,
      memberId,
      memberName: memberData.fullName,
      monthNumber,
      expectedAmount: monthSummary.expectedAmount,
      amount,
      previousPaidTotal,
      newPaidTotal,
      kind,
      remarks:
        remarks?.trim() ||
        (kind === 'FULL'
          ? `Month ${monthNumber} full installment`
          : `Month ${monthNumber} partial payment`),
      adminUid,
      createdAt: serverTimestamp(),
      createdAtMs: nowMs,
    });

    tx.update(memberRef, {
      [`monthlyPayments.${monthNumber}`]: {
        month: monthNumber,
        expectedAmount: monthSummary.expectedAmount,
        paidAmount: newPaidTotal,
        outstandingAmount: newOutstanding,
        status: newStatus,
        lastPaymentAt: serverTimestamp(),
        lastPaymentAtMs: nowMs,
      },
      totalPaid: increment(amount),
      updatedAt: serverTimestamp(),
    });

    tx.update(batchRef, {
      totalCollected: increment(amount),
      updatedAt: serverTimestamp(),
    });

    tx.update(schemeRef, {
      totalCollected: increment(amount),
      ...(isFullInstallmentNow && monthNumber === batchData.currentMonth
        ? { pendingPayments: increment(-1) }
        : {}),
      updatedAt: serverTimestamp(),
    });

    tx.set(doc(adminCollection('auditLogs')), {
      transactionType: kind === 'FULL' ? 'PAYMENT_RECEIVED' : 'PARTIAL_PAYMENT',
      schemeId,
      schemeName,
      batchId,
      batchNumber,
      memberId,
      memberName: memberData.fullName,
      monthNumber,
      amount,
      previousValue: `₹${previousPaidTotal} (${monthSummary.status})`,
      newValue: `₹${newPaidTotal} (${newStatus})`,
      remarks:
        remarks?.trim() ||
        `Recorded ${kind === 'FULL' ? 'full' : 'partial'} payment for Month ${monthNumber}`,
      adminUid,
      adminEmail,
      timestamp: serverTimestamp(),
    });

    if (newStatus === 'Partially Paid') {
      tx.set(doc(adminCollection('notifications')), {
        title: 'Partial Payment Recorded',
        message: `${memberData.fullName} paid ₹${amount.toLocaleString('en-IN')} for Month ${monthNumber}. Outstanding: ₹${newOutstanding.toLocaleString('en-IN')}.`,
        category: 'PARTIAL_PAYMENT',
        schemeId,
        batchId,
        memberId,
        read: false,
        createdAt: serverTimestamp(),
      });
    }
  });
}

export interface CorrectPaymentParams {
  schemeId: string;
  schemeName: string;
  batchId: string;
  batchNumber: number;
  memberId: string;
  monthNumber: number;
  newPaidTotal: number;
  reason: string;
  adminUid: string;
  adminEmail: string;
}

export async function correctMemberPayment(
  params: CorrectPaymentParams
): Promise<void> {
  if (!db) throw new Error('Firestore not initialized');
  const {
    schemeId,
    schemeName,
    batchId,
    batchNumber,
    memberId,
    monthNumber,
    newPaidTotal,
    reason,
    adminUid,
    adminEmail,
  } = params;

  if (!reason.trim()) {
    throw new Error('A correction reason is required for audit compliance.');
  }
  if (!Number.isInteger(newPaidTotal) || newPaidTotal < 0) {
    throw new Error('Corrected paid total must be a non-negative whole rupee amount.');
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
  const schemeRef = adminDoc('chitSchemes', schemeId);
  const paymentRef = doc(
    adminCollection(
      'chitSchemes',
      schemeId,
      'batches',
      batchId,
      'members',
      memberId,
      'payments'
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
    const monthSummary = memberData.monthlyPayments?.[monthNumber];
    if (!monthSummary) throw new Error(`Month ${monthNumber} record not found.`);

    if (newPaidTotal > monthSummary.expectedAmount) {
      throw new Error(
        `Corrected total cannot exceed expected installment ₹${monthSummary.expectedAmount.toLocaleString('en-IN')}.`
      );
    }

    const previousPaidTotal = monthSummary.paidAmount;
    if (newPaidTotal === previousPaidTotal) {
      throw new Error('New paid total is identical to the existing amount.');
    }

    const delta = newPaidTotal - previousPaidTotal;
    const newOutstanding = monthSummary.expectedAmount - newPaidTotal;
    const newStatus: PaymentStatus =
      newPaidTotal === 0
        ? 'Not Paid'
        : newOutstanding === 0
          ? 'Paid'
          : 'Partially Paid';

    const isReversal = newPaidTotal === 0;
    const nowMs = Date.now();

    tx.set(paymentRef, {
      id: paymentRef.id,
      schemeId,
      batchId,
      memberId,
      memberName: memberData.fullName,
      monthNumber,
      expectedAmount: monthSummary.expectedAmount,
      amount: delta,
      previousPaidTotal,
      newPaidTotal,
      kind: isReversal ? 'REVERSAL' : 'CORRECTION',
      remarks: reason.trim(),
      adminUid,
      createdAt: serverTimestamp(),
      createdAtMs: nowMs,
    });

    tx.update(memberRef, {
      [`monthlyPayments.${monthNumber}`]: {
        month: monthNumber,
        expectedAmount: monthSummary.expectedAmount,
        paidAmount: newPaidTotal,
        outstandingAmount: newOutstanding,
        status: newStatus,
        lastPaymentAt: serverTimestamp(),
        lastPaymentAtMs: nowMs,
      },
      totalPaid: increment(delta),
      updatedAt: serverTimestamp(),
    });

    tx.update(batchRef, {
      totalCollected: increment(delta),
      updatedAt: serverTimestamp(),
    });

    tx.update(schemeRef, {
      totalCollected: increment(delta),
      updatedAt: serverTimestamp(),
    });

    tx.set(doc(adminCollection('auditLogs')), {
      transactionType: isReversal ? 'PAYMENT_REVERSAL' : 'PAYMENT_CORRECTION',
      schemeId,
      schemeName,
      batchId,
      batchNumber,
      memberId,
      memberName: memberData.fullName,
      monthNumber,
      amount: Math.abs(delta),
      previousValue: `₹${previousPaidTotal} (${monthSummary.status})`,
      newValue: `₹${newPaidTotal} (${newStatus})`,
      remarks: reason.trim(),
      adminUid,
      adminEmail,
      timestamp: serverTimestamp(),
    });
  });
}

// TODO: DEV ONLY — remove this function and its UI button after finishing the project.
export async function completeAllPaymentsForBatch(params: {
  schemeId: string;
  schemeName: string;
  batchId: string;
  batchNumber: number;
  adminUid: string;
  adminEmail: string;
}): Promise<{ recordsCreated: number; totalAdded: number }> {
  if (!db) throw new Error('Firestore not initialized');
  const { schemeId, schemeName, batchId, batchNumber, adminUid, adminEmail } = params;

  const membersSnap = await getDocs(
    adminCollection('chitSchemes', schemeId, 'batches', batchId, 'members')
  );
  if (membersSnap.empty) {
    return { recordsCreated: 0, totalAdded: 0 };
  }

  const nowMs = Date.now();
  const wb = writeBatch(db);
  let recordsCreated = 0;
  let totalAdded = 0;

  for (const mDoc of membersSnap.docs) {
    const memberData = mDoc.data() as ChitMember;
    const updatedMonthly: Record<number, ChitMember['monthlyPayments'][number]> = {
      ...(memberData.monthlyPayments ?? {}),
    };
    let memberAdded = 0;

    for (let month = 1; month <= 10; month++) {
      const mp = updatedMonthly[month];
      if (!mp || mp.status === 'Paid' || mp.outstandingAmount <= 0) continue;

      const delta = mp.outstandingAmount;
      const paymentRef = doc(
        adminCollection(
          'chitSchemes',
          schemeId,
          'batches',
          batchId,
          'members',
          mDoc.id,
          'payments'
        )
      );

      wb.set(paymentRef, {
        id: paymentRef.id,
        schemeId,
        batchId,
        memberId: mDoc.id,
        memberName: memberData.fullName,
        monthNumber: month,
        expectedAmount: mp.expectedAmount,
        amount: delta,
        previousPaidTotal: mp.paidAmount,
        newPaidTotal: mp.expectedAmount,
        kind: mp.paidAmount === 0 ? 'FULL' : 'PARTIAL',
        remarks: `Month ${month} completed (DEV)`,
        adminUid,
        createdAt: serverTimestamp(),
        createdAtMs: nowMs,
      });

      updatedMonthly[month] = {
        month,
        expectedAmount: mp.expectedAmount,
        paidAmount: mp.expectedAmount,
        outstandingAmount: 0,
        status: 'Paid',
        lastPaymentAt: serverTimestamp(),
        lastPaymentAtMs: nowMs,
      };

      memberAdded += delta;
      totalAdded += delta;
      recordsCreated++;
    }

    if (memberAdded > 0) {
      wb.update(mDoc.ref, {
        monthlyPayments: updatedMonthly,
        totalPaid: increment(memberAdded),
        updatedAt: serverTimestamp(),
      });
    }
  }

  if (recordsCreated === 0) {
    return { recordsCreated: 0, totalAdded: 0 };
  }

  wb.update(adminDoc('chitSchemes', schemeId, 'batches', batchId), {
    totalCollected: increment(totalAdded),
    updatedAt: serverTimestamp(),
  });

  wb.update(adminDoc('chitSchemes', schemeId), {
    totalCollected: increment(totalAdded),
    updatedAt: serverTimestamp(),
  });

  wb.set(doc(adminCollection('auditLogs')), {
    transactionType: 'PAYMENT_RECEIVED',
    schemeId,
    schemeName,
    batchId,
    batchNumber,
    amount: totalAdded,
    remarks: `DEV: Marked all unpaid months Paid across ${membersSnap.size} members (${recordsCreated} payment records).`,
    adminUid,
    adminEmail,
    timestamp: serverTimestamp(),
  });

  await wb.commit();
  return { recordsCreated, totalAdded };
}


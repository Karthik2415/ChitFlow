import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

initializeApp();
const db = getFirestore();

async function assertAdmin(uid: string | undefined, claims: Record<string, unknown> | undefined) {
  if (!uid) {
    throw new HttpsError('unauthenticated', 'Authentication required.');
  }
  if (claims?.admin === true) return uid;

  const adminDoc = await db.collection('admins').doc(uid).get();
  if (!adminDoc.exists || adminDoc.data()?.active !== true) {
    throw new HttpsError('permission-denied', 'Authorized administrator access required.');
  }
  return uid;
}

export const recordPaymentSecure = onCall(
  { region: 'asia-south1' },
  async (request) => {
    const adminUid = await assertAdmin(request.auth?.uid, request.auth?.token);
    const { schemeId, batchId, memberId, monthNumber, amount, remarks } =
      request.data as {
        schemeId: string;
        batchId: string;
        memberId: string;
        monthNumber: number;
        amount: number;
        remarks?: string;
      };

    if (!schemeId || !batchId || !memberId) {
      throw new HttpsError('invalid-argument', 'Missing scheme, batch, or member ID.');
    }
    if (!Number.isInteger(monthNumber) || monthNumber < 1 || monthNumber > 10) {
      throw new HttpsError('invalid-argument', 'Month must be between 1 and 10.');
    }
    if (!Number.isInteger(amount) || amount <= 0) {
      throw new HttpsError('invalid-argument', 'Amount must be a positive integer.');
    }

    const memberRef = db
      .collection('chitSchemes')
      .doc(schemeId)
      .collection('batches')
      .doc(batchId)
      .collection('members')
      .doc(memberId);
    const batchRef = db
      .collection('chitSchemes')
      .doc(schemeId)
      .collection('batches')
      .doc(batchId);
    const schemeRef = db.collection('chitSchemes').doc(schemeId);
    const paymentRef = memberRef.collection('payments').doc();

    await db.runTransaction(async (tx) => {
      const [memberSnap, batchSnap] = await Promise.all([
        tx.get(memberRef),
        tx.get(batchRef),
      ]);
      if (!memberSnap.exists || !batchSnap.exists) {
        throw new HttpsError('not-found', 'Member or batch not found.');
      }
      const batchData = batchSnap.data()!;
      if (batchData.status === 'Completed') {
        throw new HttpsError('failed-precondition', 'Completed batch is read-only.');
      }

      const memberData = memberSnap.data()!;
      const mp = memberData.monthlyPayments?.[monthNumber];
      if (!mp) {
        throw new HttpsError('failed-precondition', 'Month record not initialized.');
      }
      if (mp.status === 'Paid' || amount > mp.outstandingAmount) {
        throw new HttpsError(
          'failed-precondition',
          'Payment exceeds outstanding amount or is already paid.'
        );
      }

      const newPaid = mp.paidAmount + amount;
      const newOutstanding = mp.expectedAmount - newPaid;
      const newStatus = newOutstanding === 0 ? 'Paid' : 'Partially Paid';

      tx.set(paymentRef, {
        id: paymentRef.id,
        schemeId,
        batchId,
        memberId,
        memberName: memberData.fullName,
        monthNumber,
        expectedAmount: mp.expectedAmount,
        amount,
        previousPaidTotal: mp.paidAmount,
        newPaidTotal: newPaid,
        kind: mp.paidAmount === 0 && newStatus === 'Paid' ? 'FULL' : 'PARTIAL',
        remarks: remarks ?? `Month ${monthNumber} payment`,
        adminUid,
        createdAt: FieldValue.serverTimestamp(),
      });

      tx.update(memberRef, {
        [`monthlyPayments.${monthNumber}`]: {
          month: monthNumber,
          expectedAmount: mp.expectedAmount,
          paidAmount: newPaid,
          outstandingAmount: newOutstanding,
          status: newStatus,
          lastPaymentAt: FieldValue.serverTimestamp(),
        },
        totalPaid: FieldValue.increment(amount),
        updatedAt: FieldValue.serverTimestamp(),
      });

      tx.update(batchRef, {
        totalCollected: FieldValue.increment(amount),
        updatedAt: FieldValue.serverTimestamp(),
      });

      tx.update(schemeRef, {
        totalCollected: FieldValue.increment(amount),
        updatedAt: FieldValue.serverTimestamp(),
      });
    });

    return { ok: true, paymentId: paymentRef.id };
  }
);

export const markChitDoneSecure = onCall(
  { region: 'asia-south1' },
  async (request) => {
    const adminUid = await assertAdmin(request.auth?.uid, request.auth?.token);
    const {
      schemeId,
      batchId,
      memberId,
      distributionMonth,
      referenceAmount,
      actualAmount,
      allowDirectWithoutRequest,
      remarks,
    } = request.data as {
      schemeId: string;
      batchId: string;
      memberId: string;
      distributionMonth: number;
      referenceAmount: number;
      actualAmount: number;
      allowDirectWithoutRequest?: boolean;
      remarks?: string;
    };

    if (!Number.isInteger(actualAmount) || actualAmount <= 0) {
      throw new HttpsError('invalid-argument', 'Actual amount must be a positive integer.');
    }

    const memberRef = db
      .collection('chitSchemes')
      .doc(schemeId)
      .collection('batches')
      .doc(batchId)
      .collection('members')
      .doc(memberId);
    const batchRef = db
      .collection('chitSchemes')
      .doc(schemeId)
      .collection('batches')
      .doc(batchId);
    const distRef = memberRef.collection('distributions').doc();

    await db.runTransaction(async (tx) => {
      const [mSnap, bSnap] = await Promise.all([tx.get(memberRef), tx.get(batchRef)]);
      if (!mSnap.exists || !bSnap.exists) {
        throw new HttpsError('not-found', 'Member or batch not found.');
      }
      if (bSnap.data()!.status === 'Completed') {
        throw new HttpsError('failed-precondition', 'Completed batch is read-only.');
      }
      const mData = mSnap.data()!;
      if (mData.distributionStatus === 'Chit Done') {
        throw new HttpsError('already-exists', 'Chit Done already recorded.');
      }
      const hasReq = mData.distributionStatus === 'Asked for Payment';
      if (!hasReq && (!allowDirectWithoutRequest || !remarks?.trim())) {
        throw new HttpsError(
          'failed-precondition',
          'Distribution requires a prior request or explicit explanation.'
        );
      }

      tx.set(distRef, {
        id: distRef.id,
        schemeId,
        batchId,
        memberId,
        memberName: mData.fullName,
        requestedMonth: mData.requestedMonth ?? null,
        distributionMonth,
        referenceAmount,
        actualAmount,
        isDirectWithoutRequest: !hasReq,
        remarks: remarks ?? '',
        adminUid,
        distributedAt: FieldValue.serverTimestamp(),
      });

      tx.update(memberRef, {
        distributionStatus: 'Chit Done',
        distributionMonth,
        referenceDistributionAmount: referenceAmount,
        actualDistributionAmount: actualAmount,
        distributionTimestamp: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });

      tx.update(batchRef, {
        totalDistributed: FieldValue.increment(actualAmount),
        updatedAt: FieldValue.serverTimestamp(),
      });
    });

    return { ok: true, distributionId: distRef.id };
  }
);


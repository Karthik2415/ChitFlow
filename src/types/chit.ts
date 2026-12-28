export type BatchStatus = 'Draft' | 'Ready' | 'Active' | 'Completed' | 'Cancelled';
export type PaymentStatus = 'Paid' | 'Partially Paid' | 'Not Paid';
export type DistributionStatus = 'None' | 'Asked for Payment' | 'Chit Done' | 'Cancelled';

export type TransactionType =
  | 'PAYMENT_RECEIVED'
  | 'PARTIAL_PAYMENT'
  | 'PAYMENT_CORRECTION'
  | 'PAYMENT_REVERSAL'
  | 'ASKED_FOR_PAYMENT'
  | 'REQUEST_CANCELLATION'
  | 'CHIT_DISTRIBUTION'
  | 'BATCH_CREATION'
  | 'BATCH_ACTIVATION'
  | 'MEMBER_REGISTRATION'
  | 'MEMBER_UPDATE'
  | 'BATCH_COMPLETION'
  | 'BATCH_DELETION';

export interface MonthlyFinancialRow {
  month: number; // 1..10
  auctionAmount: number;
  amountReceived: number;
  kasar: number;
  collectionPerMember: number;
}

export interface FinancialConfigSnapshot {
  versionId: string;
  chitValue: number;
  totalMonths: number;
  membersCount: number;
  months: MonthlyFinancialRow[];
  createdAt?: unknown;
}

export interface ChitScheme {
  id: string;
  name: string;
  chitValue: number;
  totalMonths: number;
  membersPerBatch: number;
  activeConfigVersion: string;
  financialSchedule: MonthlyFinancialRow[];
  isDefault: boolean;
  totalBatches: number;
  activeBatches: number;
  completedBatches: number;
  totalMembers: number;
  totalCollected: number;
  pendingPayments: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MemberMonthlySummary {
  month: number;
  expectedAmount: number;
  paidAmount: number;
  outstandingAmount: number;
  status: PaymentStatus;
  lastPaymentAt?: unknown;
  lastPaymentAtMs?: number;
}

export interface ChitMember {
  id: string;
  schemeId: string;
  batchId: string;
  slotNumber: number; // 1..10
  fullName: string;
  mobileNumber: string; // normalized 10-digit Indian mobile e.g. 9876543210
  registrationDate: unknown;
  registrationDateMs?: number;
  monthlyPayments: Record<number, MemberMonthlySummary>;
  totalPaid: number;
  distributionStatus: DistributionStatus;
  requestedMonth: number | null;
  requestTimestamp?: unknown;
  requestTimestampMs?: number;
  distributionMonth: number | null;
  referenceDistributionAmount: number | null;
  actualDistributionAmount: number | null;
  distributionTimestamp?: unknown;
  distributionTimestampMs?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChitBatch {
  id: string;
  schemeId: string;
  schemeName: string;
  chitValue: number;
  batchNumber: number;
  batchCode?: string;
  status: BatchStatus;
  startDate: string; // YYYY-MM-DD
  currentMonth: number; // 1..10
  configVersionId: string;
  financialSchedule: MonthlyFinancialRow[];
  membersCount: number;
  totalExpectedAllMonths: number;
  totalCollected: number;
  totalDistributed: number;
  activatedAt?: unknown;
  completedAt?: unknown;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentRecord {
  id: string;
  schemeId: string;
  batchId: string;
  memberId: string;
  memberName: string;
  monthNumber: number;
  expectedAmount: number;
  amount: number;
  previousPaidTotal: number;
  newPaidTotal: number;
  kind: 'FULL' | 'PARTIAL' | 'CORRECTION' | 'REVERSAL';
  remarks: string;
  adminUid: string;
  createdAt?: unknown;
  createdAtMs?: number;
}

export interface DistributionRequestRecord {
  id: string;
  schemeId: string;
  batchId: string;
  memberId: string;
  memberName: string;
  requestedMonth: number;
  status: 'Active' | 'Cancelled' | 'Fulfilled';
  remarks: string;
  adminUid: string;
  requestedAt?: unknown;
  requestedAtMs?: number;
  cancelledAt?: unknown;
  cancelledAtMs?: number;
  cancelReason?: string;
}

export interface DistributionRecord {
  id: string;
  schemeId: string;
  batchId: string;
  memberId: string;
  memberName: string;
  requestedMonth: number | null;
  distributionMonth: number;
  referenceAmount: number;
  actualAmount: number;
  isDirectWithoutRequest: boolean;
  remarks: string;
  adminUid: string;
  distributedAt?: unknown;
  distributedAtMs?: number;
}

export interface AuditLogEvent {
  id: string;
  transactionType: TransactionType;
  schemeId: string;
  schemeName?: string;
  batchId: string;
  batchNumber?: number;
  batchCode?: string;
  memberId?: string;
  memberName?: string;
  monthNumber?: number;
  amount?: number;
  previousValue?: string;
  newValue?: string;
  remarks: string;
  adminUid: string;
  adminEmail?: string;
  timestamp?: unknown;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  category:
    | 'PENDING_PAYMENT'
    | 'PARTIAL_PAYMENT'
    | 'UNPAID_MEMBER'
    | 'ASKED_FOR_PAYMENT'
    | 'PENDING_DISTRIBUTION'
    | 'COMPLETED_DISTRIBUTION'
    | 'COMPLETED_BATCH';
  schemeId?: string;
  batchId?: string;
  memberId?: string;
  read: boolean;
  createdAt?: unknown;
}

export interface AdminUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string | null;
  role: 'admin' | 'super_admin';
}


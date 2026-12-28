import type { MonthlyFinancialRow } from '../types/chit';

export const MEMBERS_PER_BATCH = 10;
export const MONTHS_PER_CYCLE = 10;

export interface DefaultSchemeTemplate {
  id: string;
  name: string;
  chitValue: number;
  versionId: string;
  schedule: MonthlyFinancialRow[];
}

export const CHIT_100000_SCHEDULE: MonthlyFinancialRow[] = [
  { month: 1, auctionAmount: 30000, amountReceived: 70000, kasar: 2500, collectionPerMember: 7500 },
  { month: 2, auctionAmount: 27000, amountReceived: 73000, kasar: 2200, collectionPerMember: 7800 },
  { month: 3, auctionAmount: 24000, amountReceived: 76000, kasar: 1900, collectionPerMember: 8100 },
  { month: 4, auctionAmount: 21000, amountReceived: 79000, kasar: 1600, collectionPerMember: 8400 },
  { month: 5, auctionAmount: 18000, amountReceived: 82000, kasar: 1300, collectionPerMember: 8700 },
  { month: 6, auctionAmount: 15000, amountReceived: 85000, kasar: 1000, collectionPerMember: 9000 },
  { month: 7, auctionAmount: 12000, amountReceived: 88000, kasar: 700, collectionPerMember: 9300 },
  { month: 8, auctionAmount: 9000, amountReceived: 91000, kasar: 500, collectionPerMember: 9500 },
  { month: 9, auctionAmount: 7000, amountReceived: 93000, kasar: 300, collectionPerMember: 9700 },
  { month: 10, auctionAmount: 4000, amountReceived: 96000, kasar: 0, collectionPerMember: 10000 },
];

export const CHIT_50000_SCHEDULE: MonthlyFinancialRow[] = [
  { month: 1, auctionAmount: 15000, amountReceived: 35000, kasar: 1250, collectionPerMember: 3750 },
  { month: 2, auctionAmount: 13500, amountReceived: 36500, kasar: 1100, collectionPerMember: 3900 },
  { month: 3, auctionAmount: 12000, amountReceived: 38000, kasar: 950, collectionPerMember: 4050 },
  { month: 4, auctionAmount: 10500, amountReceived: 39500, kasar: 800, collectionPerMember: 4200 },
  { month: 5, auctionAmount: 9000, amountReceived: 41000, kasar: 650, collectionPerMember: 4350 },
  { month: 6, auctionAmount: 7500, amountReceived: 42500, kasar: 500, collectionPerMember: 4500 },
  { month: 7, auctionAmount: 6000, amountReceived: 44000, kasar: 350, collectionPerMember: 4650 },
  { month: 8, auctionAmount: 4500, amountReceived: 45500, kasar: 250, collectionPerMember: 4750 },
  { month: 9, auctionAmount: 3500, amountReceived: 46500, kasar: 150, collectionPerMember: 4850 },
  { month: 10, auctionAmount: 2000, amountReceived: 48000, kasar: 0, collectionPerMember: 5000 },
];

export const CHIT_25000_SCHEDULE: MonthlyFinancialRow[] = [
  { month: 1, auctionAmount: 7500, amountReceived: 17500, kasar: 625, collectionPerMember: 1875 },
  { month: 2, auctionAmount: 6750, amountReceived: 18250, kasar: 550, collectionPerMember: 1950 },
  { month: 3, auctionAmount: 6000, amountReceived: 19000, kasar: 475, collectionPerMember: 2025 },
  { month: 4, auctionAmount: 5250, amountReceived: 19750, kasar: 400, collectionPerMember: 2100 },
  { month: 5, auctionAmount: 4500, amountReceived: 20500, kasar: 325, collectionPerMember: 2175 },
  { month: 6, auctionAmount: 3750, amountReceived: 21250, kasar: 250, collectionPerMember: 2250 },
  { month: 7, auctionAmount: 3000, amountReceived: 22000, kasar: 175, collectionPerMember: 2325 },
  { month: 8, auctionAmount: 2250, amountReceived: 22750, kasar: 125, collectionPerMember: 2375 },
  { month: 9, auctionAmount: 1750, amountReceived: 23250, kasar: 75, collectionPerMember: 2425 },
  { month: 10, auctionAmount: 1000, amountReceived: 24000, kasar: 0, collectionPerMember: 2500 },
];

export const DEFAULT_CHIT_SCHEMES: DefaultSchemeTemplate[] = [
  {
    id: 'chit-100000',
    name: '₹1,00,000 Chit',
    chitValue: 100000,
    versionId: 'v1',
    schedule: CHIT_100000_SCHEDULE,
  },
  {
    id: 'chit-50000',
    name: '₹50,000 Chit',
    chitValue: 50000,
    versionId: 'v1',
    schedule: CHIT_50000_SCHEDULE,
  },
  {
    id: 'chit-25000',
    name: '₹25,000 Chit',
    chitValue: 25000,
    versionId: 'v1',
    schedule: CHIT_25000_SCHEDULE,
  },
];

export function getMonthFinancialRow(
  schedule: MonthlyFinancialRow[],
  month: number
): MonthlyFinancialRow {
  const found = schedule.find((row) => row.month === month);
  if (!found) {
    throw new Error(`Invalid month ${month} for financial schedule`);
  }
  return found;
}

export function getExpectedBatchCollection(
  schedule: MonthlyFinancialRow[],
  month: number,
  membersCount = MEMBERS_PER_BATCH
): number {
  const row = getMonthFinancialRow(schedule, month);
  return row.collectionPerMember * membersCount;
}

export function getTotalBatchExpectedAllMonths(
  schedule: MonthlyFinancialRow[],
  membersCount = MEMBERS_PER_BATCH
): number {
  return schedule.reduce((sum, row) => sum + row.collectionPerMember * membersCount, 0);
}

/**
 * Generates a proportional 10-month schedule for custom schemes created by the administrator,
 * preserving integer rupees and matching the standard ₹1,00,000 chit ratios.
 */
export function buildProportionalSchedule(chitValue: number): MonthlyFinancialRow[] {
  const ratio = chitValue / 100000;
  return CHIT_100000_SCHEDULE.map((row) => ({
    month: row.month,
    auctionAmount: Math.round(row.auctionAmount * ratio),
    amountReceived: Math.round(row.amountReceived * ratio),
    kasar: Math.round(row.kasar * ratio),
    collectionPerMember: Math.round(row.collectionPerMember * ratio),
  }));
}


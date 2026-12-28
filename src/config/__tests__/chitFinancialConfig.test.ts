import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CHIT_SCHEMES,
  MEMBERS_PER_BATCH,
  MONTHS_PER_CYCLE,
  getExpectedBatchCollection,
  getMonthFinancialRow,
} from '../chitFinancialConfig';
import { formatINR, formatISTDateTime, isValidIndianMobile, normalizeIndianMobile } from '../../utils/format';

describe('CHITFLOW Financial Configuration', () => {
  it('contains exact 3 default schemes with 10 months each', () => {
    expect(DEFAULT_CHIT_SCHEMES).toHaveLength(3);
    for (const scheme of DEFAULT_CHIT_SCHEMES) {
      expect(scheme.schedule).toHaveLength(MONTHS_PER_CYCLE);
      scheme.schedule.forEach((row, idx) => {
        expect(row.month).toBe(idx + 1);
        expect(Number.isInteger(row.auctionAmount)).toBe(true);
        expect(Number.isInteger(row.amountReceived)).toBe(true);
        expect(Number.isInteger(row.kasar)).toBe(true);
        expect(Number.isInteger(row.collectionPerMember)).toBe(true);
      });
    }
  });

  it('matches exact ₹1,00,000 chit numbers and batch expected collections', () => {
    const s100 = DEFAULT_CHIT_SCHEMES.find((s) => s.chitValue === 100000)!;
    expect(getMonthFinancialRow(s100.schedule, 1)).toEqual({
      month: 1,
      auctionAmount: 30000,
      amountReceived: 70000,
      kasar: 2500,
      collectionPerMember: 7500,
    });
    expect(getExpectedBatchCollection(s100.schedule, 1, MEMBERS_PER_BATCH)).toBe(75000);
    expect(getExpectedBatchCollection(s100.schedule, 10, MEMBERS_PER_BATCH)).toBe(100000);
  });

  it('matches exact ₹50,000 and ₹25,000 chit Month 1 and Month 10 values', () => {
    const s50 = DEFAULT_CHIT_SCHEMES.find((s) => s.chitValue === 50000)!;
    expect(getExpectedBatchCollection(s50.schedule, 1)).toBe(37500);
    expect(getMonthFinancialRow(s50.schedule, 10).amountReceived).toBe(48000);

    const s25 = DEFAULT_CHIT_SCHEMES.find((s) => s.chitValue === 25000)!;
    expect(getExpectedBatchCollection(s25.schedule, 1)).toBe(18750);
    expect(getMonthFinancialRow(s25.schedule, 10).collectionPerMember).toBe(2500);
  });

  it('validates and normalizes Indian mobile numbers and formats INR', () => {
    expect(normalizeIndianMobile('+91 98765 43210')).toBe('9876543210');
    expect(isValidIndianMobile('9876543210')).toBe(true);
    expect(isValidIndianMobile('1234567890')).toBe(false);
    expect(formatINR(75000)).toBe('₹75,000');
  });

  it('formats Firestore-style Timestamp objects using `this` safely', () => {
    const fakeTimestamp = {
      seconds: 1798449000,
      toDate() {
        return new Date(this.seconds * 1000);
      },
    };
    const formatted = formatISTDateTime(fakeTimestamp);
    expect(formatted).not.toBe('—');
    expect(formatted).toContain('2026');
  });
});


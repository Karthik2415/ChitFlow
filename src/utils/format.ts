const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export function formatINR(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return '₹0';
  }
  return inrFormatter.format(Math.round(amount));
}

export function normalizeIndianMobile(input: string): string {
  const digits = input.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

export function isValidIndianMobile(input: string): boolean {
  const normalized = normalizeIndianMobile(input);
  return /^[6-9]\d{9}$/.test(normalized);
}

export function formatPhoneDisplay(mobile: string): string {
  const normalized = normalizeIndianMobile(mobile);
  if (normalized.length === 10) {
    return `+91 ${normalized.slice(0, 5)} ${normalized.slice(5)}`;
  }
  return mobile;
}

export function getTelHref(mobile: string): string {
  const normalized = normalizeIndianMobile(mobile);
  return `tel:+91${normalized}`;
}

export function toDateObject(value: unknown): Date | null {
  if (!value) return null;
  let d: Date | null = null;
  if (value instanceof Date) {
    d = value;
  } else if (
    typeof value === 'object' &&
    value !== null &&
    'toDate' in value &&
    typeof (value as { toDate?: unknown }).toDate === 'function'
  ) {
    try {
      d = (value as { toDate: () => Date }).toDate();
    } catch {
      d = null;
    }
  } else if (typeof value === 'object' && value !== null && 'seconds' in value) {
    const sec = (value as { seconds: number }).seconds;
    if (typeof sec === 'number') {
      d = new Date(sec * 1000);
    }
  } else if (typeof value === 'object' && value !== null && '_seconds' in value) {
    const sec = (value as { _seconds: number })._seconds;
    if (typeof sec === 'number') {
      d = new Date(sec * 1000);
    }
  } else if (typeof value === 'string' || typeof value === 'number') {
    d = new Date(value);
  }
  if (!d || Number.isNaN(d.getTime())) return null;
  return d;
}

/**
 * Formats a timestamp in Asia/Kolkata as "DD MMM YYYY, hh:mm AM/PM"
 */
export function formatISTDateTime(value: unknown): string {
  const date = toDateObject(value);
  if (!date) return '—';
  const parts = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(date);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const day = get('day');
  const month = get('month');
  const year = get('year');
  const hour = get('hour');
  const minute = get('minute');
  const dayPeriod = get('dayPeriod').toUpperCase();
  return `${day} ${month} ${year}, ${hour}:${minute} ${dayPeriod}`;
}

export function formatISTDate(value: unknown): string {
  const date = toDateObject(value);
  if (!date) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function getBatchLabel(batch: {
  schemeId?: string;
  batchCode?: string;
  batchNumber: number;
}): string {
  if (batch.batchCode?.trim()) {
    return batch.batchCode.trim().toUpperCase();
  }
  if (batch.schemeId === 'chit-100000' && batch.batchNumber === 1) {
    return 'DEC26101';
  }
  return `Batch ${batch.batchNumber}`;
}

export function getBatchCodeGuide(chitValue: number): {
  schemeCode: string;
  exampleMonth: string;
  exampleCode: string;
  shortLabel: string;
} {
  if (chitValue === 100000) {
    return { schemeCode: '1', exampleMonth: 'JAN', exampleCode: 'JAN26101', shortLabel: '₹1L chit' };
  }
  if (chitValue === 50000) {
    return { schemeCode: '5', exampleMonth: 'MAR', exampleCode: 'MAR26501', shortLabel: '₹50K chit' };
  }
  if (chitValue === 25000) {
    return { schemeCode: '2', exampleMonth: 'SEP', exampleCode: 'SEP26201', shortLabel: '₹25K chit' };
  }
  const digit = String(chitValue)[0] || '1';
  return {
    schemeCode: digit,
    exampleMonth: 'JAN',
    exampleCode: `JAN26${digit}01`,
    shortLabel: `${formatINR(chitValue)} chit`,
  };
}


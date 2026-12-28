import type { ReactNode } from 'react';

export type BadgeTone =
  | 'success'
  | 'error'
  | 'upcoming'
  | 'active'
  | 'completed'
  | 'asked'
  | 'partial'
  | 'neutral';

const TONE_MAP: Record<BadgeTone, string> = {
  success: 'bg-[#edf7f2] text-[#276847]',
  error: 'bg-[#fff0ef] text-[#a43c36]',
  upcoming: 'bg-[#fff5df] text-[#986b17]',
  active: 'bg-[#e7f6ef] text-[#24734d]',
  completed: 'bg-[#eef1f5] text-[#667589]',
  asked: 'bg-[#f2ecfb] text-[#62429a]',
  partial: 'bg-[#fef3c7] text-[#92400e]',
  neutral: 'bg-[#edf2f7] text-[#435c77]',
};

export function StatusBadge({
  tone,
  children,
  className = '',
}: {
  tone: BadgeTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold tracking-wide whitespace-nowrap ${TONE_MAP[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function getPaymentTone(status: string): BadgeTone {
  if (status === 'Paid') return 'success';
  if (status === 'Partially Paid') return 'partial';
  return 'error';
}

export function getDistributionTone(status: string): BadgeTone {
  if (status === 'Chit Done') return 'success';
  if (status === 'Asked for Payment') return 'asked';
  if (status === 'Cancelled') return 'error';
  return 'neutral';
}

export function getBatchTone(status: string): BadgeTone {
  if (status === 'Active') return 'active';
  if (status === 'Completed') return 'completed';
  if (status === 'Ready' || status === 'Draft') return 'upcoming';
  return 'error';
}


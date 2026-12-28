import { AlertTriangle, Inbox, Loader2, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';

export function LoadingState({ label = 'Loading CHITFLOW data...' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-14 px-4 text-center">
      <Loader2 className="w-8 h-8 text-[#754426] animate-spin mb-3" />
      <p className="text-[13px] font-semibold text-[#71839a]">{label}</p>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="cf-card flex flex-col items-center justify-center text-center py-12 px-5">
      <div className="w-12 h-12 rounded-2xl bg-[#f5e9df] text-[#754426] flex items-center justify-center mb-3">
        <Inbox className="w-6 h-6" />
      </div>
      <h3 className="text-[16px] font-bold text-[#17395d]">{title}</h3>
      <p className="text-[13px] text-[#71839a] max-w-sm mt-1 mb-4">{description}</p>
      {action}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="cf-card border-[#f4c7c3] bg-[#fff0ef]/70 flex flex-col items-center text-center py-10 px-5">
      <div className="w-11 h-11 rounded-2xl bg-[#fff0ef] text-[#a43c36] flex items-center justify-center mb-3">
        <AlertTriangle className="w-5 h-5" />
      </div>
      <h3 className="text-[15px] font-bold text-[#a43c36]">Something went wrong</h3>
      <p className="text-[13px] text-[#71839a] max-w-md mt-1 mb-4">{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="cf-btn-secondary">
          <RefreshCw className="w-4 h-4" />
          Retry
        </button>
      )}
    </div>
  );
}


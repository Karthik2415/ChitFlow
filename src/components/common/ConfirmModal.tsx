import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmDisabled?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: ReactNode;
}

export function ConfirmModal({
  open,
  title,
  subtitle,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  confirmDisabled = false,
  loading = false,
  onConfirm,
  onCancel,
  children,
}: ConfirmModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !loading && onCancel()}
            className="fixed inset-0 bg-[#17395d]/45 backdrop-blur-sm"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ duration: 0.18 }}
            role="dialog"
            aria-modal="true"
            className="relative z-10 w-full max-w-md rounded-2xl bg-white border border-[#e5ebf2] p-5 sm:p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 mb-3">
              <div>
                <p className="eyebrow-label mb-1">CONFIRMATION</p>
                <h3 className="text-[18px] font-extrabold text-[#17395d] leading-snug">
                  {title}
                </h3>
                {subtitle && (
                  <p className="text-[13px] text-[#71839a] mt-1">{subtitle}</p>
                )}
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={onCancel}
                className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#71839a] hover:bg-[#edf2f7]"
                aria-label="Close dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {children && <div className="my-4">{children}</div>}

            <div className="flex items-center justify-end gap-2.5 mt-5 pt-3 border-t border-[#e5ebf2]">
              <button
                type="button"
                disabled={loading}
                onClick={onCancel}
                className="cf-btn-secondary flex-1 sm:flex-none"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                disabled={loading || confirmDisabled}
                onClick={onConfirm}
                className="cf-btn-primary flex-1 sm:flex-none"
              >
                {loading ? 'Processing...' : confirmLabel}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}


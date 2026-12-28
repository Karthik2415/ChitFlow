import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  isValid,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';

interface CustomDatePickerProps {
  id?: string;
  value: string; // YYYY-MM-DD or ''
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  disabled?: boolean;
  allowClear?: boolean;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export function CustomDatePicker({
  id,
  value,
  onChange,
  placeholder = 'Select date',
  ariaLabel,
  className = '',
  disabled = false,
  allowClear = true,
}: CustomDatePickerProps) {
  const parsedValue = useMemo(() => {
    if (!value) return null;
    const d = parseISO(value);
    return isValid(d) ? d : null;
  }, [value]);

  const [open, setOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState<Date>(() => parsedValue ?? new Date());
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open && parsedValue) {
      setViewMonth(parsedValue);
    }
  }, [open, parsedValue]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(viewMonth));
    const end = endOfWeek(endOfMonth(viewMonth));
    const list: Date[] = [];
    let current = start;
    while (current <= end) {
      list.push(current);
      current = addDays(current, 1);
    }
    return list;
  }, [viewMonth]);

  const handleSelectDate = (date: Date) => {
    onChange(format(date, 'yyyy-MM-dd'));
    setOpen(false);
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={`cf-input flex items-center justify-between gap-2 text-left cursor-pointer ${
          open
            ? '!border-[#a66b42] !shadow-[0_0_0_4px_rgba(154,98,60,0.16)]'
            : ''
        } ${disabled ? 'opacity-55 cursor-not-allowed' : ''}`}
      >
        <span className="inline-flex items-center gap-2.5 min-w-0">
          <Calendar className="w-4 h-4 text-[#754426] shrink-0" />
          <span
            className={`truncate font-semibold ${
              parsedValue ? 'text-[#193957]' : 'text-[#71839a]'
            }`}
          >
            {parsedValue ? format(parsedValue, 'dd MMM yyyy') : placeholder}
          </span>
        </span>
        {allowClear && parsedValue && !disabled && (
          <span
            role="button"
            tabIndex={0}
            aria-label="Clear date"
            onClick={(e) => {
              e.stopPropagation();
              onChange('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.stopPropagation();
                onChange('');
              }
            }}
            className="p-1 rounded-lg hover:bg-[#edf2f7] text-[#71839a]"
          >
            <X className="w-3.5 h-3.5" />
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            className="absolute left-0 z-40 mt-1.5 w-[292px] max-w-[calc(100vw-32px)] rounded-[15px] bg-white border border-[#e5ebf2] shadow-[0_18px_40px_rgba(23,57,93,0.16)] p-3.5"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 mb-3">
              <button
                type="button"
                onClick={() => setViewMonth((m) => subMonths(m, 1))}
                className="w-9 h-9 rounded-xl bg-[#f4f7fb] hover:bg-[#edf2f7] text-[#17395d] flex items-center justify-center cursor-pointer"
                aria-label="Previous month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-[14px] font-extrabold text-[#17395d]">
                {format(viewMonth, 'MMMM yyyy')}
              </span>
              <button
                type="button"
                onClick={() => setViewMonth((m) => addMonths(m, 1))}
                className="w-9 h-9 rounded-xl bg-[#f4f7fb] hover:bg-[#edf2f7] text-[#17395d] flex items-center justify-center cursor-pointer"
                aria-label="Next month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Weekday headers */}
            <div className="grid grid-cols-7 gap-1 mb-1">
              {WEEKDAYS.map((wd) => (
                <div
                  key={wd}
                  className="text-center text-[10px] font-bold uppercase tracking-wider text-[#71839a] py-1"
                >
                  {wd}
                </div>
              ))}
            </div>

            {/* Day grid */}
            <div className="grid grid-cols-7 gap-1">
              {days.map((day) => {
                const inMonth = isSameMonth(day, viewMonth);
                const selected = parsedValue ? isSameDay(day, parsedValue) : false;
                const today = isToday(day);
                return (
                  <button
                    key={day.toISOString()}
                    type="button"
                    onClick={() => handleSelectDate(day)}
                    className={`h-9 rounded-[10px] text-[12.5px] font-bold transition-all cursor-pointer ${
                      selected
                        ? 'text-white shadow-sm'
                        : inMonth
                          ? today
                            ? 'bg-[#f5e9df] text-[#754426] hover:bg-[#eadfd4]'
                            : 'text-[#17395d] hover:bg-[#f4f7fb]'
                          : 'text-[#b5c2d1] hover:bg-[#f4f7fb]'
                    }`}
                    style={
                      selected
                        ? {
                            background:
                              'linear-gradient(110deg, #5b3019, #a66b42)',
                          }
                        : undefined
                    }
                  >
                    {format(day, 'd')}
                  </button>
                );
              })}
            </div>

            {/* Footer actions */}
            <div className="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-[#e5ebf2]">
              <button
                type="button"
                onClick={() => handleSelectDate(new Date())}
                className="text-[12px] font-bold text-[#754426] hover:underline px-2 py-1 cursor-pointer"
              >
                Today
              </button>
              {allowClear && (
                <button
                  type="button"
                  onClick={() => {
                    onChange('');
                    setOpen(false);
                  }}
                  className="text-[12px] font-bold text-[#71839a] hover:text-[#17395d] px-2 py-1 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}


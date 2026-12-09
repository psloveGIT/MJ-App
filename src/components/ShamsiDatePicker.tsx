import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import {
  PERSIAN_MONTH_NAMES,
  PERSIAN_WEEKDAY_SHORT,
  formatJalali,
  getJalaliDayOfWeek,
  getJalaliMonthDays,
  getTodayShamsi,
  normalizeDigits,
  parseShamsiString,
} from '../utils/jalali';

interface ShamsiDatePickerProps {
  id?: string;
  value: string; // Canonical YYYY/MM/DD Shamsi or ""
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  allowClear?: boolean;
  disabled?: boolean;
  compact?: boolean;
  className?: string;
}

export const ShamsiDatePicker: React.FC<ShamsiDatePickerProps> = ({
  id,
  value,
  onChange,
  placeholder = '1405/09/18',
  ariaLabel,
  allowClear = false,
  disabled = false,
  compact = false,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [inputText, setInputText] = useState(value);

  const today = useMemo(() => parseShamsiString(getTodayShamsi())!, []);
  const selected = useMemo(() => parseShamsiString(value), [value]);

  const [viewYear, setViewYear] = useState<number>(selected?.jy ?? today.jy);
  const [viewMonth, setViewMonth] = useState<number>(selected?.jm ?? today.jm);

  useEffect(() => {
    setInputText(value);
    const parsed = parseShamsiString(value);
    if (parsed) {
      setViewYear(parsed.jy);
      setViewMonth(parsed.jm);
    }
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const calendarCells = useMemo(() => {
    const daysInMonth = getJalaliMonthDays(viewYear, viewMonth);
    const firstWeekday = getJalaliDayOfWeek(viewYear, viewMonth, 1); // 0=Sat..6=Fri
    const cells: Array<{ day: number | null }> = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push({ day: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const handlePrevMonth = () => {
    if (viewMonth === 1) {
      setViewYear((y) => Math.max(1350, y - 1));
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 12) {
      setViewYear((y) => Math.min(1450, y + 1));
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSelectDay = (day: number) => {
    const formatted = formatJalali({ jy: viewYear, jm: viewMonth, jd: day });
    setInputText(formatted);
    onChange(formatted);
    setOpen(false);
  };

  const handleToday = () => {
    const todayStr = getTodayShamsi();
    setViewYear(today.jy);
    setViewMonth(today.jm);
    setInputText(todayStr);
    onChange(todayStr);
    setOpen(false);
  };

  const handleClear = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setInputText('');
    onChange('');
    setOpen(false);
  };

  const handleTextChange = (raw: string) => {
    const normalized = normalizeDigits(raw);
    setInputText(normalized);
    if (!normalized.trim()) {
      if (allowClear) onChange('');
      return;
    }
    const parsed = parseShamsiString(normalized);
    if (parsed) {
      const canonical = formatJalali(parsed);
      setViewYear(parsed.jy);
      setViewMonth(parsed.jm);
      onChange(canonical);
    }
  };

  const handleBlur = () => {
    if (!inputText.trim()) {
      if (allowClear) {
        onChange('');
      } else {
        setInputText(value);
      }
      return;
    }
    const parsed = parseShamsiString(inputText);
    if (parsed) {
      const canonical = formatJalali(parsed);
      setInputText(canonical);
      onChange(canonical);
    } else {
      setInputText(value);
    }
  };

  const years = useMemo(() => {
    const list: number[] = [];
    for (let y = today.jy - 5; y <= today.jy + 5; y++) {
      list.push(y);
    }
    if (!list.includes(viewYear)) list.push(viewYear);
    return list.sort((a, b) => a - b);
  }, [today.jy, viewYear]);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative flex items-center">
        <input
          id={id}
          type="text"
          dir={inputText ? 'ltr' : 'rtl'}
          disabled={disabled}
          aria-label={ariaLabel || placeholder}
          value={inputText}
          onChange={(e) => handleTextChange(e.target.value)}
          onBlur={handleBlur}
          onFocus={() => {
            if (!disabled) setOpen(true);
          }}
          placeholder={placeholder}
          className={`w-full rounded-lg border border-slate-300 bg-white text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 outline-none transition disabled:bg-slate-100 disabled:text-slate-400 ${
            inputText ? 'font-mono text-left' : 'text-right'
          } ${
            compact
              ? 'text-xs py-1.5 pl-8 pr-2.5'
              : 'text-sm py-2 pl-9 pr-3'
          }`}
        />

        <div className="absolute left-2 flex items-center gap-1">
          {allowClear && value && !disabled && (
            <button
              type="button"
              onClick={handleClear}
              title="پاک کردن تاریخ"
              className="p-0.5 text-slate-400 hover:text-rose-600 rounded transition"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            disabled={disabled}
            onClick={() => setOpen((o) => !o)}
            title="انتخاب تاریخ شمسی"
            className="p-0.5 text-slate-500 hover:text-blue-700 transition disabled:opacity-50"
          >
            <Calendar className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
          </button>
        </div>
      </div>

      {open && !disabled && (
        <div
          dir="rtl"
          className="absolute right-0 mt-1.5 z-50 w-72 bg-white border border-slate-200 rounded-xl shadow-xl p-3 select-none"
        >
          {/* Header: Month & Year Navigation */}
          <div className="flex items-center justify-between gap-1.5 mb-3">
            <button
              type="button"
              onClick={handlePrevMonth}
              title="ماه قبل"
              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 transition"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1.5 flex-1 justify-center">
              <select
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                className="text-xs font-bold text-slate-800 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 focus:border-blue-600 outline-none"
              >
                {PERSIAN_MONTH_NAMES.map((mName, idx) => (
                  <option key={mName} value={idx + 1}>
                    {mName}
                  </option>
                ))}
              </select>
              <select
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                className="text-xs font-bold font-mono text-slate-800 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 focus:border-blue-600 outline-none"
              >
                {years.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleNextMonth}
              title="ماه بعد"
              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 transition"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>

          {/* Weekday labels */}
          <div className="grid grid-cols-7 gap-1 mb-1.5 text-center">
            {PERSIAN_WEEKDAY_SHORT.map((wd, idx) => (
              <div
                key={wd}
                className={`text-[11px] font-bold py-1 ${
                  idx === 6 ? 'text-rose-600' : 'text-slate-500'
                }`}
              >
                {wd}
              </div>
            ))}
          </div>

          {/* Day grid */}
          <div className="grid grid-cols-7 gap-1">
            {calendarCells.map((cell, idx) => {
              if (!cell.day) {
                return <div key={`empty-${idx}`} className="h-8" />;
              }
              const isSelected =
                selected?.jy === viewYear &&
                selected?.jm === viewMonth &&
                selected?.jd === cell.day;
              const isToday =
                today.jy === viewYear &&
                today.jm === viewMonth &&
                today.jd === cell.day;
              const isFriday = idx % 7 === 6;

              return (
                <button
                  key={cell.day}
                  type="button"
                  onClick={() => handleSelectDay(cell.day!)}
                  className={`h-8 rounded-lg text-xs font-semibold tabular-nums transition flex items-center justify-center ${
                    isSelected
                      ? 'bg-[#1D4ED8] text-white font-bold shadow-sm'
                      : isToday
                        ? 'bg-blue-50 text-[#1D4ED8] border border-blue-300 font-bold hover:bg-blue-100'
                        : isFriday
                          ? 'text-rose-600 hover:bg-rose-50'
                          : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          {/* Footer actions */}
          <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleToday}
              className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-[#1D4ED8] text-xs font-bold transition"
            >
              امروز ({getTodayShamsi()})
            </button>
            {allowClear && (
              <button
                type="button"
                onClick={handleClear}
                className="px-2.5 py-1 rounded-lg text-slate-500 hover:bg-slate-100 text-xs font-semibold transition"
              >
                پاک کردن
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { BookedSlot } from '../types';
import { getRemainingStockForDate } from '../utils/availability';
import { getTodayISO } from '../utils/format';

interface AvailabilityCalendarProps {
  vehicleId: string;
  totalStock: number;
  slots: BookedSlot[];
  startDate: string;
  endDate: string;
  quantity?: number;
  onSelectRange?: (start: string, end: string) => void;
}

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const DAY_HEADERS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export const AvailabilityCalendar: React.FC<AvailabilityCalendarProps> = ({
  vehicleId,
  totalStock,
  slots,
  startDate,
  endDate,
  quantity = 1,
  onSelectRange,
}) => {
  const todayIso = getTodayISO(0);
  const initialRef = useMemo(() => {
    const parsed = new Date(`${startDate || todayIso}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) {
      const now = new Date();
      return { year: now.getFullYear(), month: now.getMonth() };
    }
    return { year: parsed.getFullYear(), month: parsed.getMonth() };
  }, [startDate, todayIso]);

  const [viewYear, setViewYear] = useState(initialRef.year);
  const [viewMonth, setViewMonth] = useState(initialRef.month);
  const [pickAnchor, setPickAnchor] = useState<string | null>(null);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: ({ iso: string; day: number; remaining: number; isPast: boolean } | null)[] = [];

    for (let i = 0; i < firstDay; i++) {
      cells.push(null);
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = toIsoDate(viewYear, viewMonth, d);
      const remaining = getRemainingStockForDate(vehicleId, totalStock, iso, slots);
      cells.push({
        iso,
        day: d,
        remaining,
        isPast: iso < todayIso,
      });
    }
    return cells;
  }, [viewYear, viewMonth, vehicleId, totalStock, slots, todayIso]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleDayClick = (iso: string, disabled: boolean) => {
    if (!onSelectRange || disabled) return;
    if (!pickAnchor) {
      setPickAnchor(iso);
      onSelectRange(iso, iso);
    } else {
      if (iso < pickAnchor) {
        onSelectRange(iso, pickAnchor);
      } else {
        onSelectRange(pickAnchor, iso);
      }
      setPickAnchor(null);
    }
  };

  return (
    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 sm:p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h4 className="font-display text-sm font-semibold text-slate-900">
          {MONTH_NAMES[viewMonth]} {viewYear}
        </h4>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handlePrevMonth}
            aria-label="Bulan sebelumnya"
            className="w-8 h-8 flex items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleNextMonth}
            aria-label="Bulan berikutnya"
            className="w-8 h-8 flex items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-500">
        {DAY_HEADERS.map((h) => (
          <div key={h} className="py-1">
            {h}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {calendarCells.map((cell, idx) => {
          if (!cell) {
            return <div key={`empty-${idx}`} className="h-11" />;
          }
          const isFull = cell.remaining < quantity;
          const isLimited = !isFull && cell.remaining < totalStock;
          const isInRange = cell.iso >= startDate && cell.iso <= endDate;
          const isEdge = cell.iso === startDate || cell.iso === endDate;
          const disabled = cell.isPast || isFull;

          let toneClass = 'bg-white border-slate-200 text-slate-800 hover:border-teal-600';
          if (cell.isPast) {
            toneClass = 'bg-slate-100 border-slate-100 text-slate-400 cursor-not-allowed';
          } else if (isFull) {
            toneClass = 'bg-red-50 border-red-200 text-red-700 cursor-not-allowed line-through';
          } else if (isEdge) {
            toneClass = 'bg-teal-700 border-teal-700 text-white font-semibold';
          } else if (isInRange) {
            toneClass = 'bg-teal-50 border-teal-300 text-teal-900 font-medium';
          } else if (isLimited) {
            toneClass = 'bg-amber-50 border-amber-200 text-amber-900 hover:border-amber-400';
          }

          return (
            <button
              key={cell.iso}
              type="button"
              disabled={disabled || !onSelectRange}
              onClick={() => handleDayClick(cell.iso, disabled)}
              title={`${cell.iso} · sisa stok ${cell.remaining}`}
              className={`h-11 rounded-lg border flex flex-col items-center justify-center transition-colors tabular-nums ${
                onSelectRange && !disabled ? 'cursor-pointer' : ''
              } ${toneClass}`}
            >
              <span className="text-xs leading-none">{cell.day}</span>
              {!cell.isPast && (
                <span
                  className={`text-[9px] leading-none mt-1 ${
                    isEdge
                      ? 'text-teal-100'
                      : isFull
                        ? 'text-red-600 no-underline'
                        : isLimited
                          ? 'text-amber-700'
                          : 'text-slate-400'
                  }`}
                >
                  {isFull ? 'Penuh' : `${cell.remaining}`}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2 border-t border-slate-200 text-[11px] text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-white border border-slate-300" />
          Tersedia
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-amber-100 border border-amber-300" />
          Terbatas
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-red-100 border border-red-300" />
          Penuh / Diblokir
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-teal-700" />
          Dipilih
        </span>
      </div>
    </div>
  );
};

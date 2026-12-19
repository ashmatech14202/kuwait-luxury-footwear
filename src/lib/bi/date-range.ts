// All BI periods use Kuwait time (UTC+3, no daylight saving), matching how orders are counted elsewhere.
export type RangePreset = 'today' | '7d' | '30d' | '90d' | 'year' | 'all' | 'custom';

export const RANGE_PRESETS: { key: RangePreset; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: '7d', label: 'Last 7 Days' },
  { key: '30d', label: 'Last 30 Days' },
  { key: '90d', label: 'Last 90 Days' },
  { key: 'year', label: 'This Year' },
  { key: 'all', label: 'All Time' },
  { key: 'custom', label: 'Custom' },
];

export interface DateRange { from: string | null; to: string | null }

const KUWAIT_OFFSET_MS = 3 * 3_600_000;
const DAY = 86_400_000;

export const kuwaitDateString = (now: Date = new Date()) => new Date(now.getTime() + KUWAIT_OFFSET_MS).toISOString().slice(0, 10);
const startOfKuwaitDay = (date: string) => new Date(`${date}T00:00:00+03:00`);
const isDate = (v: string | null | undefined): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(startOfKuwaitDay(v).getTime());

export const resolveRange = (preset: RangePreset, customFrom?: string | null, customTo?: string | null, now: Date = new Date()): DateRange => {
  const today = startOfKuwaitDay(kuwaitDateString(now));
  const tomorrow = new Date(today.getTime() + DAY);
  const back = (days: number): DateRange => ({ from: new Date(tomorrow.getTime() - days * DAY).toISOString(), to: tomorrow.toISOString() });
  switch (preset) {
    case 'today': return back(1);
    case '7d': return back(7);
    case '30d': return back(30);
    case '90d': return back(90);
    case 'year': return { from: startOfKuwaitDay(`${kuwaitDateString(now).slice(0, 4)}-01-01`).toISOString(), to: tomorrow.toISOString() };
    case 'custom': {
      if (!isDate(customFrom)) return { from: null, to: null };
      const from = startOfKuwaitDay(customFrom);
      const end = isDate(customTo) ? startOfKuwaitDay(customTo) : today;
      return { from: from.toISOString(), to: new Date(Math.max(end.getTime(), from.getTime()) + DAY).toISOString() };
    }
    default: return { from: null, to: null };
  }
};

/** The period of the same length that ends where this one starts. All Time has none. */
export const previousRange = (range: DateRange): DateRange | null => {
  if (!range.from || !range.to) return null;
  const from = new Date(range.from).getTime();
  const to = new Date(range.to).getTime();
  return { from: new Date(from - (to - from)).toISOString(), to: range.from };
};

export const percentChange = (current: number, previous: number): number | null =>
  previous === 0 ? null : ((current - previous) / Math.abs(previous)) * 100;

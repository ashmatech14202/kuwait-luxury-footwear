import { useMemo, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, Calendar, Download, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { RANGE_PRESETS, resolveRange, previousRange, type DateRange, type RangePreset } from '@/lib/bi/date-range';

export const kwd = (v: number | null | undefined) => `${(Number(v) || 0).toFixed(3)} KWD`;
export const fmtDate = (v: string | null | undefined) => (v ? new Date(v).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');

export const OUTCOME_BADGE: Record<string, string> = {
  delivered: 'bg-green-100 text-green-700',
  returned: 'bg-rose-100 text-rose-700',
  cancelled: 'bg-red-100 text-red-700',
  pending: 'bg-yellow-100 text-yellow-700',
};
export const OUTCOME_LABEL: Record<string, string> = { delivered: 'Delivered', returned: 'Returned', cancelled: 'Cancelled', pending: 'Pending' };
export const OUTCOME_COLOR: Record<string, string> = {
  delivered: 'hsl(142, 71%, 40%)', returned: 'hsl(346, 77%, 50%)', cancelled: 'hsl(0, 72%, 45%)', pending: 'hsl(43, 96%, 50%)',
};

export const OutcomeBadge = ({ outcome }: { outcome: string }) => (
  <span className={`px-2 py-0.5 text-[10px] font-body font-bold rounded-full uppercase whitespace-nowrap ${OUTCOME_BADGE[outcome] || 'bg-secondary text-muted-foreground'}`}>
    {OUTCOME_LABEL[outcome] || outcome}
  </span>
);

export const PageHeader = ({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) => (
  <div className="mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
    <div>
      <h1 className="font-heading text-2xl sm:text-3xl font-bold uppercase tracking-wider text-foreground">{title}</h1>
      {subtitle && <p className="font-body text-sm text-muted-foreground mt-1">{subtitle}</p>}
    </div>
    {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
  </div>
);

export const Panel = ({ title, hint, actions, children, className = '' }: { title?: string; hint?: string; actions?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={`bg-card border border-border rounded-lg p-4 sm:p-6 ${className}`}>
    {(title || actions) && (
      <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
        <div>
          {title && <h2 className="font-heading text-base sm:text-lg font-bold uppercase tracking-wider text-foreground">{title}</h2>}
          {hint && <p className="font-body text-xs text-muted-foreground mt-0.5">{hint}</p>}
        </div>
        {actions}
      </div>
    )}
    {children}
  </section>
);

export const LoadingState = ({ label = 'Loading…' }: { label?: string }) => (
  <div className="flex items-center justify-center gap-2 py-12 text-muted-foreground font-body text-sm" role="status">
    <Loader2 className="w-4 h-4 animate-spin" /> {label}
  </div>
);

export const ErrorState = ({ error, onRetry }: { error: unknown; onRetry?: () => void }) => (
  <div className="flex flex-col items-center gap-3 py-10 text-center" role="alert">
    <AlertTriangle className="w-6 h-6 text-destructive" />
    <p className="font-body text-sm text-foreground">This report could not be loaded.</p>
    <p className="font-body text-xs text-muted-foreground max-w-md">{(error as any)?.message || 'Please try again.'}</p>
    {onRetry && <Button variant="outline" size="sm" onClick={onRetry}>Try again</Button>}
  </div>
);

export const EmptyState = ({ label }: { label: string }) => (
  <p className="py-10 text-center font-body text-sm text-muted-foreground">{label}</p>
);

export const ExportButton = ({ onClick, label = 'Export CSV', disabled, busy }: { onClick: () => void; label?: string; disabled?: boolean; busy?: boolean }) => (
  <Button variant="outline" size="sm" onClick={onClick} disabled={disabled || busy} className="gap-1.5">
    {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />} {label}
  </Button>
);

export const StatCard = ({ label, value, sub, delta, invertDelta, onClick, tone = 'default' }: {
  label: string; value: ReactNode; sub?: ReactNode; delta?: number | null; invertDelta?: boolean; onClick?: () => void; tone?: 'default' | 'good' | 'bad' | 'warn';
}) => {
  const toneClass = tone === 'good' ? 'text-green-600' : tone === 'bad' ? 'text-destructive' : tone === 'warn' ? 'text-amber-600' : 'text-primary';
  const good = delta !== null && delta !== undefined && (invertDelta ? delta < 0 : delta > 0);
  const body = (
    <>
      <p className="font-body text-[11px] uppercase tracking-wider text-muted-foreground mb-1">{label}</p>
      <p className={`font-heading text-xl sm:text-2xl font-bold ${toneClass}`}>{value}</p>
      {sub && <p className="font-body text-xs text-muted-foreground mt-1">{sub}</p>}
      {delta !== undefined && (
        <p className={`font-body text-xs mt-1 font-semibold ${delta === null || delta === 0 ? 'text-muted-foreground' : good ? 'text-green-600' : 'text-destructive'}`}>
          {delta === null ? 'No earlier data' : `${delta > 0 ? '▲' : delta < 0 ? '▼' : ''} ${Math.abs(delta).toFixed(1)}% vs previous period`}
        </p>
      )}
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} className="text-left bg-card border border-border p-4 rounded-lg hover:border-primary/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-colors" title="View these orders">
      {body}
    </button>
  ) : <div className="bg-card border border-border p-4 rounded-lg">{body}</div>;
};

/** Date period kept in the page address, so a report link opens on the same period. */
export const useBIRange = (defaultPreset: RangePreset = '30d') => {
  const [params, setParams] = useSearchParams();
  const raw = params.get('range') as RangePreset | null;
  const preset: RangePreset = RANGE_PRESETS.some(p => p.key === raw) ? raw! : defaultPreset;
  const from = params.get('from') || '';
  const to = params.get('to') || '';
  const compare = params.get('compare') === '1';
  const range: DateRange = useMemo(() => resolveRange(preset, from, to), [preset, from, to]);
  const previous = useMemo(() => previousRange(range), [range]);
  const update = (patch: Record<string, string | null>) => setParams(prev => {
    const next = new URLSearchParams(prev);
    for (const [k, v] of Object.entries(patch)) { if (v === null || v === '') next.delete(k); else next.set(k, v); }
    return next;
  }, { replace: true });
  const label = preset === 'custom' ? (from ? `${from} → ${to || 'today'}` : 'Custom') : RANGE_PRESETS.find(p => p.key === preset)!.label;
  return { preset, from, to, compare, range, previous, update, label };
};

export const BIDateFilter = ({ state, showCompare = false }: { state: ReturnType<typeof useBIRange>; showCompare?: boolean }) => (
  <div className="bg-card border border-border rounded-lg p-3 sm:p-4 mb-6">
    <div className="flex flex-wrap items-center gap-2">
      <Calendar className="w-4 h-4 text-muted-foreground" />
      {RANGE_PRESETS.map(p => (
        <button key={p.key} type="button" onClick={() => state.update({ range: p.key })} aria-pressed={state.preset === p.key}
          className={`px-3 py-1.5 text-xs font-body rounded-md transition-colors ${state.preset === p.key ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground hover:text-foreground'}`}>
          {p.label}
        </button>
      ))}
      {state.preset === 'custom' && (
        <div className="flex items-center gap-2">
          <input type="date" aria-label="From date" value={state.from} onChange={e => state.update({ from: e.target.value })}
            className="px-3 py-1.5 text-xs font-body border border-border bg-background rounded-md text-foreground focus:outline-none focus:border-primary" />
          <span className="text-xs text-muted-foreground">to</span>
          <input type="date" aria-label="To date" value={state.to} onChange={e => state.update({ to: e.target.value })}
            className="px-3 py-1.5 text-xs font-body border border-border bg-background rounded-md text-foreground focus:outline-none focus:border-primary" />
        </div>
      )}
      {showCompare && (
        <label className={`ml-auto flex items-center gap-2 font-body text-xs ${state.previous ? 'text-foreground' : 'text-muted-foreground'}`}>
          <input type="checkbox" checked={state.compare && !!state.previous} disabled={!state.previous}
            onChange={e => state.update({ compare: e.target.checked ? '1' : null })} />
          Compare with previous period
        </label>
      )}
    </div>
    <p className="font-body text-[11px] text-muted-foreground mt-2">Periods use Kuwait time and the date each order was placed.</p>
  </div>
);

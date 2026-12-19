import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, History, UserCheck, UserPlus } from 'lucide-react';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { useBIThresholds, useCustomerHistory } from '@/hooks/useBI';
import { DEFAULT_THRESHOLDS } from '@/lib/bi/thresholds';
import { classifyCustomer, findDuplicateOrders, resolveReason } from '@/lib/bi/classify';
import { normalizePhone } from '@/lib/bi/phone';
import { OutcomeBadge, fmtDate } from './shared';

interface Props {
  phone: string;
  /** The order being viewed, left out of the "previous orders" numbers. */
  excludeOrderId?: string | null;
  /** Products in the new/current order, for the duplicate check. */
  productIds?: string[];
  /** When the current order was placed (defaults to now, for a new order). */
  referenceTime?: string | null;
}

const SEGMENT_BADGE: Record<string, string> = {
  new: 'bg-secondary text-foreground',
  repeat: 'bg-blue-100 text-blue-700',
  loyal: 'bg-green-100 text-green-700',
  frequent_returns: 'bg-rose-100 text-rose-700',
  frequent_cancellations: 'bg-red-100 text-red-700',
  manual_review: 'bg-amber-100 text-amber-800',
};

/** Admin-only: previous orders for this phone number, with warnings. Never shown on the storefront. */
const CustomerHistoryCard = ({ phone, excludeOrderId, productIds, referenceTime }: Props) => {
  const { hasPermission } = useAdminAuth();
  const [debounced, setDebounced] = useState(phone);
  useEffect(() => { const t = setTimeout(() => setDebounced(phone), 400); return () => clearTimeout(t); }, [phone]);
  const normalized = normalizePhone(debounced);
  const ready = normalized.length >= 8;
  const { data: history, isLoading, error } = useCustomerHistory(ready ? normalized : null);
  const { data: thresholds = DEFAULT_THRESHOLDS } = useBIThresholds();

  const view = useMemo(() => {
    if (!history) return null;
    const previous = history.orders.filter(o => o.id !== excludeOrderId);
    if (previous.length === 0) return null;
    const count = (outcome: string) => previous.filter(o => o.outcome === outcome).length;
    const counts = { delivered: count('delivered'), returned: count('returned'), cancelled: count('cancelled'), pending: count('pending') };
    const issues = new Map<string, number>();
    let refused = 0;
    for (const o of previous) {
      if (o.outcome !== 'returned' && o.outcome !== 'cancelled') continue;
      const reason = resolveReason(o);
      if (reason.key === 'customer_refused_delivery') refused += 1;
      const label = reason.key === 'unmatched_note' ? (o.cancellation_note || reason.label) : reason.label;
      issues.set(label, (issues.get(label) || 0) + 1);
    }
    const verdict = classifyCustomer(counts, thresholds);
    const duplicates = findDuplicateOrders(history.orders, {
      excludeId: excludeOrderId, productIds, referenceTime: referenceTime ? new Date(referenceTime) : undefined,
    }, thresholds);
    return { previous, counts, issues: [...issues.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5), verdict, duplicates, refused };
  }, [history, excludeOrderId, productIds, referenceTime, thresholds]);

  if (!ready) return null;
  const fullHistoryPath = hasPermission('business_intelligence')
    ? `/admin/bi/customers?phone=${encodeURIComponent(normalized)}`
    : hasPermission('customer_lookup') ? `/admin/customer-lookup?phone=${encodeURIComponent(normalized)}` : null;

  if (isLoading) return <div className="border border-border rounded-lg p-4 font-body text-xs text-muted-foreground" role="status">Checking previous orders for this number…</div>;
  if (error) return <div className="border border-border rounded-lg p-4 font-body text-xs text-destructive" role="alert">Customer history could not be checked.</div>;
  if (!view) {
    return (
      <div className="border border-border rounded-lg p-4 flex items-center gap-2" data-testid="customer-history-card">
        <UserPlus className="w-4 h-4 text-muted-foreground" />
        <p className="font-body text-sm text-foreground">New customer — no previous orders with this number.</p>
      </div>
    );
  }

  const { previous, counts, issues, verdict, duplicates, refused } = view;
  const warn = verdict.warning || refused > 0;

  return (
    <div className={`rounded-lg border p-4 space-y-3 ${warn ? 'border-amber-400 bg-amber-50' : 'border-border bg-card'}`} data-testid="customer-history-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <UserCheck className="w-4 h-4 text-primary" />
          <h3 className="font-heading text-sm font-bold uppercase tracking-wider text-foreground">Existing Customer Found</h3>
        </div>
        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${SEGMENT_BADGE[verdict.segment]}`}>{verdict.label}</span>
      </div>

      {warn && (
        <div className="flex items-start gap-2 rounded-md bg-amber-100 border border-amber-300 p-2.5" role="alert">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <p className="font-body text-xs text-amber-900">
            <span className="font-bold">Check before sending this order. </span>
            {verdict.warning ? verdict.reason : ''}{refused > 0 ? ` ${refused} earlier delivery refusal${refused === 1 ? '' : 's'}.` : ''}
            {' '}This is a warning only — you decide whether to proceed, verify or cancel.
          </p>
        </div>
      )}

      <div className="grid grid-cols-4 gap-2 text-center">
        {[
          ['Previous', previous.length, 'text-foreground'], ['Delivered', counts.delivered, 'text-green-700'],
          ['Returned', counts.returned, 'text-rose-700'], ['Cancelled', counts.cancelled, 'text-red-700'],
        ].map(([label, value, cls]) => (
          <div key={label as string} className="bg-background border border-border rounded-md py-2">
            <p className={`font-heading text-lg font-bold ${cls}`}>{value}</p>
            <p className="font-body text-[10px] uppercase tracking-wider text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>

      {issues.length > 0 && (
        <div>
          <p className="font-body text-[10px] uppercase tracking-wider text-muted-foreground font-bold mb-1">Previous issues</p>
          <ul className="font-body text-xs text-foreground space-y-0.5">
            {issues.map(([label, n]) => <li key={label}>• {label}{n > 1 ? ` (${n}×)` : ''}</li>)}
          </ul>
        </div>
      )}

      <p className="font-body text-xs text-muted-foreground">
        Last order: <span className="text-foreground font-semibold">{fmtDate(previous[0]?.created_at)}</span>
        {!verdict.warning && <> · {verdict.reason}</>}
      </p>

      {duplicates.length > 0 && (
        <div className="rounded-md border border-destructive/40 bg-destructive/5 p-2.5" role="alert">
          <p className="font-body text-xs font-bold text-destructive mb-1">Possible duplicate order</p>
          <ul className="space-y-1">
            {duplicates.slice(0, 5).map(d => (
              <li key={d.order.id} className="font-body text-xs text-foreground flex flex-wrap items-center gap-1.5">
                <Link to={`/admin/orders/${d.order.id}`} target="_blank" className="font-semibold text-primary hover:underline">{d.order.order_number}</Link>
                <OutcomeBadge outcome={d.order.outcome} />
                <span className="text-muted-foreground">{fmtDate(d.order.created_at)} · {d.flags.join(' · ')}</span>
              </li>
            ))}
          </ul>
          <p className="font-body text-[11px] text-muted-foreground mt-1">Nothing is merged or deleted automatically.</p>
        </div>
      )}

      {fullHistoryPath && (
        <Link to={fullHistoryPath} target="_blank" className="inline-flex items-center gap-1.5 font-body text-xs font-semibold text-primary hover:underline">
          <History className="w-3.5 h-3.5" /> View Full Customer History
        </Link>
      )}
    </div>
  );
};

export default CustomerHistoryCard;

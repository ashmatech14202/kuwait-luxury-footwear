import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { downloadCsv } from '@/lib/bi/csv';
import { resolveReason } from '@/lib/bi/classify';
import { EmptyState, ErrorState, ExportButton, LoadingState, OutcomeBadge, fmtDate, kwd } from './shared';

export interface DrilldownOrder {
  id: string; order_number: string; created_at: string; outcome: string; status?: string; total?: number;
  customer_name?: string | null; customer_phone?: string | null; shipping_address?: string | null;
  reason_key?: string | null; reason_label?: string | null; reason_group?: string | null; reason_notes?: string | null;
  cancellation_note?: string | null; detail?: string;
}

interface Props {
  open: boolean; onOpenChange: (open: boolean) => void; title: string; description?: string;
  orders?: DrilldownOrder[]; loading?: boolean; error?: unknown;
}

const PAGE = 40;

const OrdersDrilldownDialog = ({ open, onOpenChange, title, description, orders, loading, error }: Props) => {
  const [shown, setShown] = useState(PAGE);
  useEffect(() => { if (open) setShown(PAGE); }, [open, title]);
  const list = orders || [];

  const exportRows = () => downloadCsv(title.replace(/[^a-z0-9]+/gi, '-').toLowerCase(), list.map(o => {
    const reason = o.outcome === 'returned' || o.outcome === 'cancelled' ? resolveReason(o) : null;
    return {
      order_number: o.order_number, date: o.created_at, result: o.outcome, status: o.status ?? '', total_kwd: o.total ?? '',
      customer: o.customer_name ?? '', phone: o.customer_phone ?? '', address: o.shipping_address ?? '',
      reason: reason?.label ?? '', reason_source: reason ? (reason.fromOldNote ? 'old note' : 'recorded') : '',
      note: o.reason_notes || o.cancellation_note || '', detail: o.detail ?? '',
    };
  }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-heading uppercase tracking-wider">{title}</DialogTitle>
          <DialogDescription>{description || 'The orders behind this number.'}</DialogDescription>
        </DialogHeader>
        {loading ? <LoadingState /> : error ? <ErrorState error={error} /> : list.length === 0 ? <EmptyState label="No orders match." /> : (
          <>
            <div className="flex items-center justify-between gap-2">
              <p className="font-body text-xs text-muted-foreground">{list.length} order{list.length === 1 ? '' : 's'}</p>
              <ExportButton onClick={exportRows} />
            </div>
            <ul className="divide-y divide-border border border-border rounded-md">
              {list.slice(0, shown).map(o => {
                const reason = o.outcome === 'returned' || o.outcome === 'cancelled' ? resolveReason(o) : null;
                return (
                  <li key={`${o.id}-${o.detail || ''}`} className="p-3 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
                    <div className="flex items-center gap-2 sm:w-44 shrink-0">
                      <Link to={`/admin/orders/${o.id}`} className="font-body text-sm font-semibold text-primary hover:underline" onClick={() => onOpenChange(false)}>{o.order_number}</Link>
                      <OutcomeBadge outcome={o.outcome} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-body text-sm text-foreground truncate">{o.customer_name || '—'} {o.customer_phone ? `· ${o.customer_phone}` : ''}</p>
                      {o.detail && <p className="font-body text-xs text-muted-foreground truncate">{o.detail}</p>}
                      {reason && (
                        <p className="font-body text-xs text-muted-foreground truncate">
                          {reason.label}{reason.fromOldNote && reason.matched ? ' (from old note)' : ''}
                          {(o.reason_notes || o.cancellation_note) ? ` — ${o.reason_notes || o.cancellation_note}` : ''}
                        </p>
                      )}
                    </div>
                    <div className="sm:text-right shrink-0">
                      <p className="font-body text-xs text-muted-foreground">{fmtDate(o.created_at)}</p>
                      {o.total !== undefined && <p className="font-body text-xs font-semibold text-foreground">{kwd(o.total)}</p>}
                    </div>
                  </li>
                );
              })}
            </ul>
            {shown < list.length && (
              <Button variant="outline" size="sm" onClick={() => setShown(s => s + PAGE)}>Show more ({list.length - shown} left)</Button>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default OrdersDrilldownDialog;

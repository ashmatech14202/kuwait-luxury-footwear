import { useOrderRecords } from '@/hooks/useBI';
import { kwd } from './shared';

const when = (v: string) => new Date(v).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Return/cancellation records and the status history of one order — nothing here is ever overwritten. */
const OrderRecordsCard = ({ orderId }: { orderId: string }) => {
  const { data, isLoading, error } = useOrderRecords(orderId);
  if (isLoading) return null;
  if (error) return <div className="bg-card border border-border rounded-lg p-6 font-body text-xs text-destructive" role="alert">Order history could not be loaded.</div>;
  const events = data?.events || [];
  const history = data?.history || [];
  if (events.length === 0 && history.length === 0) return null;

  return (
    <div className="bg-card border border-border rounded-lg p-6 space-y-5">
      {events.length > 0 && (
        <div>
          <h3 className="font-heading text-sm font-bold uppercase tracking-wider text-muted-foreground mb-3">Return & Cancellation Records</h3>
          <ul className="space-y-3">
            {events.map(e => (
              <li key={e.id} className="border-l-2 border-destructive/50 pl-3">
                <p className="font-body text-sm font-semibold text-foreground">
                  {e.is_partial ? 'Partial return' : e.event_type === 'returned' ? 'Returned' : 'Cancelled'} · {e.reason_label}
                </p>
                <p className="font-body text-[11px] uppercase tracking-wider text-muted-foreground">{e.reason_group}-related</p>
                {e.notes && <p className="font-body text-xs text-foreground mt-0.5">{e.notes}</p>}
                {Array.isArray(e.items) && e.items.length > 0 && (
                  <p className="font-body text-xs text-muted-foreground mt-0.5">
                    {e.items.map((i: any) => `${i.productName}${i.size ? ` (${i.size})` : ''} × ${i.quantity}`).join(', ')}
                  </p>
                )}
                {Number(e.refund_amount) > 0 && <p className="font-body text-xs text-foreground mt-0.5">Refund: {kwd(Number(e.refund_amount))}</p>}
                <p className="font-body text-[11px] text-muted-foreground mt-0.5">{e.created_by_email || 'Unknown'} · {when(e.created_at)}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
      {history.length > 0 && (
        <div>
          <h3 className="font-heading text-sm font-bold uppercase tracking-wider text-muted-foreground mb-3">Status History</h3>
          <ol className="space-y-2">
            {history.map(h => (
              <li key={h.id} className="font-body text-xs text-foreground flex flex-wrap justify-between gap-x-3">
                <span>{h.from_status ? `${h.from_status} → ` : 'Created as '}<span className="font-semibold">{h.to_status}</span></span>
                <span className="text-muted-foreground">{h.changed_by_email || (h.from_status ? 'Unknown' : 'Website')} · {when(h.created_at)}</span>
              </li>
            ))}
          </ol>
          <p className="font-body text-[11px] text-muted-foreground mt-2">Changes are recorded from 19 Dec 2026 onward.</p>
        </div>
      )}
    </div>
  );
};

export default OrderRecordsCard;

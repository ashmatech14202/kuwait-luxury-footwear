import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useReasonCategories, useRecordOrderOutcome } from '@/hooks/useBI';
import { logActivity } from '@/lib/activity-log';

export type OutcomeAction = 'cancelled' | 'undelivered' | 'partial_return';

interface OrderLike { id: string; order_number: string; status: string; items: any; total?: number | string | null }

interface Props {
  order: OrderLike | null;
  action: OutcomeAction | null;
  onClose: () => void;
  onDone?: () => void;
}

const GROUP_LABEL: Record<string, string> = { customer: 'Customer-related', product: 'Product-related', delivery: 'Delivery-related', other: 'Other' };
const TITLE: Record<OutcomeAction, string> = { cancelled: 'Cancel order', undelivered: 'Mark as undelivered', partial_return: 'Record a return' };

/** A reason is required whenever an order is cancelled or returned; every record is kept. */
const OutcomeReasonDialog = ({ order, action, onClose, onDone }: Props) => {
  const { data: reasons = [], isLoading: loadingReasons } = useReasonCategories();
  const record = useRecordOrderOutcome();
  const items: any[] = useMemo(() => (Array.isArray(order?.items) ? order!.items : []), [order]);

  const [eventType, setEventType] = useState<'cancelled' | 'returned'>('cancelled');
  const [reasonKey, setReasonKey] = useState('');
  const [notes, setNotes] = useState('');
  const [refund, setRefund] = useState('');
  const [qty, setQty] = useState<Record<number, number>>({});

  useEffect(() => {
    if (!order || !action) return;
    const wentOut = ['shipped', 'undelivered', 'delivered'].includes(order.status);
    setEventType(action === 'cancelled' && !wentOut ? 'cancelled' : 'returned');
    setReasonKey(''); setNotes(''); setRefund('');
    // Full cancel/return covers every line; a partial return starts empty.
    setQty(action === 'partial_return' ? {} : Object.fromEntries(items.map((i, idx) => [idx, Number(i.quantity) || 0])));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.id, action]);

  if (!order || !action) return null;
  const partial = action === 'partial_return';
  const groups = ['customer', 'product', 'delivery', 'other']
    .map(g => ({ group: g, list: reasons.filter(r => r.is_active && r.reason_group === g) }))
    .filter(g => g.list.length > 0);
  const selected = items.map((i, idx) => ({ item: i, idx, quantity: Math.min(Number(i.quantity) || 0, qty[idx] || 0) })).filter(s => s.quantity > 0);
  const refundAmount = Number(refund) || 0;
  const needsNote = reasonKey === 'other' && !notes.trim();
  const invalid = !reasonKey || needsNote || refundAmount < 0 || (partial && selected.length === 0);

  const submit = async () => {
    if (invalid) return;
    try {
      await record.mutateAsync({
        orderId: order.id,
        status: partial ? null : action,
        eventType: partial ? 'returned' : action === 'undelivered' ? 'returned' : eventType,
        reasonKey, notes: notes.trim(), refundAmount, isPartial: partial,
        items: selected.map(s => ({
          lineIndex: s.idx, productId: s.item.productId || '', productName: s.item.productName || '',
          size: s.item.size ?? '', color: s.item.color ?? '', quantity: s.quantity, price: Number(s.item.price) || 0,
        })),
      });
      const label = reasons.find(r => r.key === reasonKey)?.label || reasonKey;
      toast.success(partial ? 'Return recorded' : `Order updated to ${action}`);
      logActivity({
        action: partial ? 'order.partial_return' : 'order.status_change', entity_type: 'order', entity_id: order.id,
        description: partial ? `Return recorded: ${label}` : `Status → ${action} (${label})`, details: { status: action, reason: reasonKey },
      });
      onDone?.();
      onClose();
    } catch (e: any) {
      toast.error(e?.message || 'Failed to save');
    }
  };

  return (
    <Dialog open onOpenChange={open => { if (!open && !record.isPending) onClose(); }}>
      <DialogContent className="max-w-lg max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-heading uppercase tracking-wider">{TITLE[action]} · {order.order_number}</DialogTitle>
          <DialogDescription>
            {partial ? 'The order stays delivered. Choose which products came back.' : 'A reason is required. It is saved with your name and the time.'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {action === 'cancelled' && (
            <fieldset>
              <legend className="font-body text-xs font-semibold text-foreground mb-1.5">What happened?</legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {([['cancelled', 'Cancelled before delivery', 'The products never left.'], ['returned', 'Returned / refused', 'The products went out and came back.']] as const).map(([value, label, hint]) => (
                  <label key={value} className={`cursor-pointer rounded-md border p-2.5 ${eventType === value ? 'border-primary bg-primary/5' : 'border-border'}`}>
                    <input type="radio" name="outcome-type" className="sr-only" checked={eventType === value} onChange={() => setEventType(value)} />
                    <span className="font-body text-sm font-semibold text-foreground block">{label}</span>
                    <span className="font-body text-xs text-muted-foreground">{hint}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          <div>
            <Label htmlFor="outcome-reason" className="font-body text-xs">Reason *</Label>
            <Select value={reasonKey} onValueChange={setReasonKey}>
              <SelectTrigger id="outcome-reason" aria-label="Reason"><SelectValue placeholder={loadingReasons ? 'Loading reasons…' : 'Choose a reason'} /></SelectTrigger>
              <SelectContent>
                {groups.map(g => (
                  <SelectGroup key={g.group}>
                    <SelectLabel>{GROUP_LABEL[g.group]}</SelectLabel>
                    {g.list.map(r => <SelectItem key={r.key} value={r.key}>{r.label}</SelectItem>)}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label htmlFor="outcome-notes" className="font-body text-xs">Additional notes {reasonKey === 'other' ? '*' : '(optional)'}</Label>
            <Textarea id="outcome-notes" value={notes} onChange={e => setNotes(e.target.value)} rows={2} placeholder="What the customer or driver said…" />
            {needsNote && <p className="font-body text-xs text-destructive mt-1">Please describe the reason when choosing “Other”.</p>}
          </div>

          <div>
            <p className="font-body text-xs font-semibold text-foreground mb-1.5">{partial ? 'Returned products *' : 'Affected products'}</p>
            <ul className="border border-border rounded-md divide-y divide-border">
              {items.map((i, idx) => {
                const max = Number(i.quantity) || 0;
                const value = qty[idx] || 0;
                return (
                  <li key={idx} className="flex items-center gap-2 p-2">
                    <Checkbox checked={value > 0} disabled={!partial} aria-label={`Include ${i.productName}`}
                      onCheckedChange={c => setQty(q => ({ ...q, [idx]: c ? max : 0 }))} />
                    <span className="flex-1 min-w-0 font-body text-xs text-foreground truncate">
                      {i.productName} {i.size ? `· ${i.size}` : ''} {i.color ? `· ${i.color}` : ''}
                    </span>
                    {partial ? (
                      <Input type="number" min={0} max={max} value={value} aria-label={`Returned quantity for ${i.productName}`}
                        onChange={e => setQty(q => ({ ...q, [idx]: Math.max(0, Math.min(max, Math.floor(Number(e.target.value) || 0))) }))}
                        className="w-16 h-8 text-xs" />
                    ) : <span className="font-body text-xs text-muted-foreground">× {max}</span>}
                    {partial && <span className="font-body text-xs text-muted-foreground">/ {max}</span>}
                  </li>
                );
              })}
            </ul>
            {partial && <p className="font-body text-[11px] text-muted-foreground mt-1">Stock is not changed automatically — add returned units back in Products if they can be sold again.</p>}
          </div>

          <div>
            <Label htmlFor="outcome-refund" className="font-body text-xs">Refund amount in KWD (if any)</Label>
            <Input id="outcome-refund" type="number" min={0} step="0.001" value={refund} onChange={e => setRefund(e.target.value)} placeholder="0.000" />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={record.isPending}>Back</Button>
          <Button onClick={submit} disabled={invalid || record.isPending} variant={partial ? 'default' : 'destructive'}>
            {record.isPending ? 'Saving…' : partial ? 'Save return' : action === 'cancelled' ? 'Cancel order' : 'Mark undelivered'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default OutcomeReasonDialog;

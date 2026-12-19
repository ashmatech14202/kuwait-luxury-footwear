import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useOrders, useUpdateOrderStatus, useUpdateOrder } from '@/hooks/useDatabase';
import { supabase } from '@/integrations/supabase/client';
import { printInvoice, printCourierSlip } from '@/components/admin/InvoicePrint';
import { Printer, Truck, ArrowLeft, Package, User, MapPin, CreditCard, Clock, Pencil, MessageCircle, StickyNote, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import AddOrderDialog from '@/components/admin/AddOrderDialog';
import SendWhatsAppDialog from '@/components/admin/SendWhatsAppDialog';
import OutcomeReasonDialog, { type OutcomeAction } from '@/components/admin/bi/OutcomeReasonDialog';
import CustomerHistoryCard from '@/components/admin/bi/CustomerHistoryCard';
import OrderRecordsCard from '@/components/admin/bi/OrderRecordsCard';
import VerificationControl from '@/components/admin/bi/VerificationControl';

const driverNoteTemplates = [
  "Customer didn't pick up the phone",
  "Customer phone switched off",
  "Customer asked to reschedule delivery",
  "Wrong / incomplete address",
  "Customer not at home",
  "Customer refused to receive the order",
  "Customer wants to change size/color",
  "Delivered successfully",
];

const statusColors: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-700 border-yellow-200',
  confirmed: 'bg-blue-100 text-blue-700 border-blue-200',
  shipped: 'bg-purple-100 text-purple-700 border-purple-200',
  delivered: 'bg-green-100 text-green-700 border-green-200',
  cancelled: 'bg-red-100 text-red-700 border-red-200',
};

const statusSteps = ['pending', 'confirmed', 'shipped', 'delivered'];

const statuses = ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'];

const OrderDetailsPage = () => {
  const { id } = useParams<{ id: string }>();
  const { data: orders = [], isLoading } = useOrders();
  const updateStatus = useUpdateOrderStatus();
  const [outcomeAction, setOutcomeAction] = useState<OutcomeAction | null>(null);
  const updateOrder = useUpdateOrder();

  const order = orders.find(o => o.id === id);

  const deliveredCount = order
    ? orders.filter(o => o.status === 'delivered' && (o.customer_phone || '').replace(/\D/g, '') === (order.customer_phone || '').replace(/\D/g, '')).length
    : 0;

  const [driverNote, setDriverNote] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  useEffect(() => {
    setDriverNote((order as any)?.driver_note || '');
  }, [order?.id, (order as any)?.driver_note]);

  const appendTemplate = (t: string) => {
    setDriverNote(prev => {
      const stamp = new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
      const line = `[${stamp}] ${t}`;
      return prev ? `${prev}\n${line}` : line;
    });
  };

  const saveDriverNote = async () => {
    if (!order) return;
    setSavingNote(true);
    try {
      await updateOrder.mutateAsync({ id: order.id, driver_note: driverNote } as any);
      toast.success('Driver note saved');
    } catch {
      toast.error('Failed to save driver note');
    } finally {
      setSavingNote(false);
    }
  };

  const handleStatusChange = async (status: string) => {
    if (!order) return;
    if (status === order.status) return;
    // Cancelling always asks for a reason (saved with who and when).
    if (status === 'cancelled') { setOutcomeAction('cancelled'); return; }
    const confirmed = window.confirm(`Are you sure you want to change status from "${order.status}" to "${status}"?`);
    if (!confirmed) return;
    try {
      await updateStatus.mutateAsync({ id: order.id, status });
      toast.success(`Order updated to ${status}`);
    } catch {
      toast.error('Failed to update');
    }
  };


  if (isLoading) return <p className="text-center py-10 text-muted-foreground">Loading...</p>;
  if (!order) return (
    <div className="text-center py-20">
      <p className="font-heading text-2xl font-bold text-foreground mb-2">Order Not Found</p>
      <Link to="/admin/orders" className="font-body text-sm text-primary hover:underline">← Back to Orders</Link>
    </div>
  );

  const items = (order.items as any[]) || [];
  const currentStepIndex = statusSteps.indexOf(order.status);
  const isCancelled = order.status === 'cancelled';

  return (
    <div>
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div className="flex items-center gap-4">
          <Link to="/admin/orders" className="p-2 hover:bg-secondary rounded-md transition-colors">
            <ArrowLeft className="w-5 h-5 text-muted-foreground" />
          </Link>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="font-heading text-2xl md:text-3xl font-bold uppercase tracking-wider text-foreground">{order.order_number}</h1>
              <span className={`px-3 py-1 text-xs font-body font-bold rounded-full uppercase border ${statusColors[order.status] || ''}`}>
                {order.status}
              </span>
            </div>
            <p className="font-body text-sm text-muted-foreground mt-1">
              Placed on {new Date(order.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })} at {new Date(order.created_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <AddOrderDialog
            order={order}
            trigger={
              <Button variant="default" size="sm" className="gap-1.5">
                <Pencil className="h-3.5 w-3.5" /> Edit Order
              </Button>
            }
          />
          <Button variant="outline" size="sm" onClick={() => printInvoice(order)} className="gap-1.5">
            <Printer className="h-3.5 w-3.5" /> Print Invoice
          </Button>
          <SendWhatsAppDialog
            order={order}
            trigger={
              <Button variant="outline" size="sm" className="gap-1.5 text-green-700 border-green-600/40 hover:bg-green-50">
                <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
              </Button>
            }
          />
          <Button variant="outline" size="sm" onClick={() => printCourierSlip(order)} className="gap-1.5">
            <Truck className="h-3.5 w-3.5" /> Courier Slip
          </Button>
        </div>
      </div>

      {/* Status Timeline */}
      {!isCancelled && (
        <div className="bg-card border border-border rounded-lg p-6 mb-6">
          <h3 className="font-heading text-sm font-bold uppercase tracking-wider text-muted-foreground mb-6">Order Progress</h3>
          <div className="flex items-center justify-between relative">
            <div className="absolute top-4 left-0 right-0 h-0.5 bg-border" />
            <div className="absolute top-4 left-0 h-0.5 bg-primary transition-all duration-500" style={{ width: `${Math.max(0, currentStepIndex) / (statusSteps.length - 1) * 100}%` }} />
            {statusSteps.map((step, i) => {
              const isCompleted = i <= currentStepIndex;
              const isCurrent = i === currentStepIndex;
              return (
                <div key={step} className="relative flex flex-col items-center z-10">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                    isCompleted ? 'bg-primary text-primary-foreground' : 'bg-card border-2 border-border text-muted-foreground'
                  } ${isCurrent ? 'ring-4 ring-primary/20' : ''}`}>
                    {i + 1}
                  </div>
                  <span className={`font-body text-xs mt-2 capitalize ${isCompleted ? 'text-foreground font-semibold' : 'text-muted-foreground'}`}>
                    {step}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Left Column - Order Items */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-card border border-border rounded-lg p-6">
            <div className="flex items-center gap-2 mb-4">
              <Package className="w-4 h-4 text-muted-foreground" />
              <h3 className="font-heading text-sm font-bold uppercase tracking-wider text-muted-foreground">Order Items</h3>
            </div>
            <div className="divide-y divide-border">
              {items.map((item: any, i: number) => (
                <div key={i} className="flex items-center justify-between py-4 first:pt-0 last:pb-0">
                  <div className="flex-1">
                    <Link
                      to={item.productId
                        ? `/admin/products?view=${item.productId}`
                        : `/admin/products?${new URLSearchParams({
                            name: String(item.productName || ''),
                            price: String(item.price || ''),
                            color: String(item.color || ''),
                            size: String(item.size || ''),
                          }).toString()}`
                      }
                      className="font-body text-sm font-semibold text-primary hover:underline"
                    >
                      {item.productName}
                    </Link>
                    <p className="font-body text-xs text-muted-foreground mt-0.5">
                      Size: {item.size} · Color: {item.color} · Qty: {item.quantity}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-body text-sm font-bold text-foreground">{(item.price * item.quantity).toFixed(3)} KWD</p>
                    {item.quantity > 1 && (
                      <p className="font-body text-xs text-muted-foreground">{Number(item.price).toFixed(3)} each</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <div className="border-t border-border mt-4 pt-4 space-y-2">
              <div className="flex justify-between font-body text-sm text-muted-foreground">
                <span>Subtotal ({items.reduce((s: number, i: any) => s + i.quantity, 0)} items)</span>
                <span>{Number(order.total).toFixed(3)} KWD</span>
              </div>
              <div className="flex justify-between font-body text-sm text-muted-foreground">
                <span>Shipping</span>
                <span className="text-green-600 font-medium">Free</span>
              </div>
              <div className="flex justify-between font-heading text-lg font-bold text-foreground pt-2 border-t border-border">
                <span>Total</span>
                <span className="text-primary">{Number(order.total).toFixed(3)} KWD</span>
              </div>
            </div>
          </div>

          {/* Notes */}
          {order.notes && (
            <div className="bg-card border border-border rounded-lg p-6">
              <h3 className="font-heading text-sm font-bold uppercase tracking-wider text-muted-foreground mb-3">Order Notes</h3>
              <p className="font-body text-sm text-foreground">{order.notes}</p>
            </div>
          )}

          {/* Order Note for Driver */}
          {order.notes && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-6">
              <div className="flex items-center gap-2 mb-3">
                <StickyNote className="w-4 h-4 text-amber-700" />
                <h3 className="font-heading text-sm font-bold uppercase tracking-wider text-amber-800">Special Note for Driver</h3>
              </div>
              <p className="font-body text-sm text-amber-900 whitespace-pre-wrap">{order.notes}</p>
            </div>
          )}

          {/* Driver Notes */}
          <div className="bg-card border border-border rounded-lg p-6">
            <div className="flex items-center gap-2 mb-3">
              <StickyNote className="w-4 h-4 text-muted-foreground" />
              <h3 className="font-heading text-sm font-bold uppercase tracking-wider text-muted-foreground">Driver Notes</h3>
            </div>
            <p className="font-body text-xs text-muted-foreground mb-3">
              Quick templates — tap to append:
            </p>
            <div className="flex flex-wrap gap-2 mb-3">
              {driverNoteTemplates.map(t => (
                <button
                  key={t}
                  type="button"
                  onClick={() => appendTemplate(t)}
                  className="px-3 py-1.5 text-xs font-body border border-border rounded-full bg-secondary hover:bg-primary hover:text-primary-foreground transition-colors"
                >
                  {t}
                </button>
              ))}
            </div>
            <Textarea
              value={driverNote}
              onChange={e => setDriverNote(e.target.value)}
              placeholder="Driver can write delivery notes here (e.g. customer didn't pick up, asked to come later, etc.)"
              rows={5}
              className="font-body text-sm"
            />
            <div className="flex justify-end mt-3">
              <Button size="sm" onClick={saveDriverNote} disabled={savingNote} className="gap-1.5">
                <Save className="h-3.5 w-3.5" /> {savingNote ? 'Saving...' : 'Save Note'}
              </Button>
            </div>
          </div>
        </div>

        {/* Right Column - Customer & Actions */}
        <div className="space-y-6">
          {/* Update Status */}
          <div className="bg-card border border-border rounded-lg p-6">
            <h3 className="font-heading text-sm font-bold uppercase tracking-wider text-muted-foreground mb-4">Update Status</h3>
            <select
              value={order.status}
              onChange={e => handleStatusChange(e.target.value)}
              className="w-full px-4 py-2.5 border border-border bg-background rounded-md font-body text-sm text-foreground focus:outline-none focus:border-primary"
            >
              {statuses.map(s => (
                <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
              ))}
            </select>
            {order.status === 'delivered' && (
              <Button variant="outline" size="sm" className="w-full mt-3" onClick={() => setOutcomeAction('partial_return')}>
                Record a return
              </Button>
            )}
            <div className="mt-4">
              <p className="font-body text-xs uppercase tracking-wider text-muted-foreground mb-1.5">Customer verification</p>
              <VerificationControl
                orderId={order.id}
                status={(order as any).verification_status}
                note={(order as any).verification_note}
                updatedBy={(order as any).verification_updated_by_email}
                updatedAt={(order as any).verification_updated_at}
              />
              {(order as any).verification_note && <p className="font-body text-xs text-muted-foreground mt-1.5">{(order as any).verification_note}</p>}
            </div>
          </div>

          <CustomerHistoryCard
            phone={order.customer_phone || ''}
            excludeOrderId={order.id}
            productIds={items.map(i => i.productId).filter(Boolean)}
            referenceTime={order.created_at}
          />

          {order.status === 'cancelled' && (order as any).cancellation_note && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-6">
              <h3 className="font-heading text-sm font-bold uppercase tracking-wider text-red-700 mb-2">Cancellation Reason</h3>
              <p className="font-body text-sm text-red-900">{(order as any).cancellation_note}</p>
              {(order as any).cancelled_by_email && (
                <p className="font-body text-xs text-red-700/80 mt-2">By {(order as any).cancelled_by_email}{(order as any).cancelled_at && ` · ${new Date((order as any).cancelled_at).toLocaleString()}`}</p>
              )}
            </div>
          )}

          {/* Customer Info */}
          <div className="bg-card border border-border rounded-lg p-6">
            <div className="flex items-center gap-2 mb-4">
              <User className="w-4 h-4 text-muted-foreground" />
              <h3 className="font-heading text-sm font-bold uppercase tracking-wider text-muted-foreground">Customer</h3>
            </div>
            <div className="space-y-3">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="font-body text-sm font-semibold text-foreground">{order.customer_name}</p>
                {deliveredCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold uppercase">
                    {deliveredCount}× Delivered
                  </span>
                )}
              </div>
              <Link to={`/admin/customer-lookup?phone=${encodeURIComponent(order.customer_phone || '')}`} className="font-body text-xs text-primary hover:underline">
                View full customer history →
              </Link>
              <div>
                <p className="font-body text-xs uppercase tracking-wider text-muted-foreground mb-0.5">Phone</p>
                <a href={`tel:${order.customer_phone}`} className="font-body text-sm text-primary hover:underline">{order.customer_phone}</a>
              </div>
              {order.customer_email && (
                <div>
                  <p className="font-body text-xs uppercase tracking-wider text-muted-foreground mb-0.5">Email</p>
                  <a href={`mailto:${order.customer_email}`} className="font-body text-sm text-primary hover:underline">{order.customer_email}</a>
                </div>
              )}
            </div>
          </div>

          {/* Shipping */}
          <div className="bg-card border border-border rounded-lg p-6">
            <div className="flex items-center gap-2 mb-4">
              <MapPin className="w-4 h-4 text-muted-foreground" />
              <h3 className="font-heading text-sm font-bold uppercase tracking-wider text-muted-foreground">Shipping Address</h3>
            </div>
            <p className="font-body text-sm text-foreground leading-relaxed">{order.shipping_address}</p>
          </div>

          {/* Payment */}
          <div className="bg-card border border-border rounded-lg p-6">
            <div className="flex items-center gap-2 mb-4">
              <CreditCard className="w-4 h-4 text-muted-foreground" />
              <h3 className="font-heading text-sm font-bold uppercase tracking-wider text-muted-foreground">Payment</h3>
            </div>
            <p className="font-body text-sm font-semibold text-foreground uppercase">{order.payment_method}</p>
          </div>

          <OrderRecordsCard orderId={order.id} />

          {/* Timestamps */}
          <div className="bg-card border border-border rounded-lg p-6">
            <div className="flex items-center gap-2 mb-4">
              <Clock className="w-4 h-4 text-muted-foreground" />
              <h3 className="font-heading text-sm font-bold uppercase tracking-wider text-muted-foreground">Timeline</h3>
            </div>
            <div className="space-y-2">
              <div className="flex justify-between font-body text-sm">
                <span className="text-muted-foreground">Created</span>
                <span className="text-foreground">{new Date(order.created_at).toLocaleDateString('en-GB')}</span>
              </div>
              <div className="flex justify-between font-body text-sm">
                <span className="text-muted-foreground">Updated</span>
                <span className="text-foreground">{new Date(order.updated_at).toLocaleDateString('en-GB')}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
      <OutcomeReasonDialog order={outcomeAction ? order : null} action={outcomeAction} onClose={() => setOutcomeAction(null)} />
    </div>
  );
};

export default OrderDetailsPage;

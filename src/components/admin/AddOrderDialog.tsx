import { useEffect, useState, type ReactNode } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Plus, Trash2, PackagePlus, Search, ChevronDown, X } from 'lucide-react';
import { useAddOrder, useUpdateOrder, useProducts, type DbOrder } from '@/hooks/useDatabase';
import CustomerHistoryCard from '@/components/admin/bi/CustomerHistoryCard';
import { useShippingMethods } from '@/hooks/useShippingMethods';
import { useQueryClient } from '@tanstack/react-query';
import { getStockAvailabilityIssues, orderItemsToStockItems } from '@/lib/stock';
import { useAllProductVariations } from '@/hooks/useProductVariations';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';

interface OrderItem {
  productId: string;
  productName: string;
  size: string;
  color: string;
  quantity: number;
  price: number;
}

const statuses = ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'];
const paymentMethods = ['cod', 'card', 'knet', 'bank_transfer'];

interface ProductPickerProps {
  products: { id: string; name: string; price: number; brand?: string; image?: string | null; images?: string[] | null; is_active?: boolean | null }[];
  selectedId: string;
  onSelect: (id: string) => void;
}

const ProductPicker = ({ products, selectedId, onSelect }: ProductPickerProps) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const selected = products.find(p => p.id === selectedId);

  const filtered = products.filter(p => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return p.name.toLowerCase().includes(q) || (p.brand || '').toLowerCase().includes(q);
  });

  const closePicker = () => {
    setOpen(false);
    setQuery('');
  };

  const productList = () => (
    <div className="p-1">
      {filtered.length === 0 && (
        <p className="px-3 py-4 text-center font-body text-sm text-muted-foreground">No products found</p>
      )}
      {filtered.map(p => {
        const img = p.image || p.images?.[0];
        return (
          <button
            key={p.id}
            type="button"
            onClick={() => { onSelect(p.id); closePicker(); }}
            className={`w-full flex items-center gap-3 px-3 py-2 rounded-md text-left transition-colors hover:bg-accent ${selectedId === p.id ? 'bg-accent' : ''}`}
          >
            {img ? (
              <img src={img} alt={p.name} className="w-10 h-10 object-cover rounded-md border border-border shrink-0" loading="lazy" />
            ) : (
              <div className="w-10 h-10 rounded-md border border-border bg-muted flex items-center justify-center text-[10px] text-muted-foreground shrink-0">No img</div>
            )}
            <div className="flex-1 min-w-0">
              <p className="font-body text-sm font-medium text-foreground truncate">{p.name}</p>
              <p className="font-body text-xs text-muted-foreground truncate">{p.brand ? `${p.brand} · ` : ''}{p.price} KWD</p>
            </div>
          </button>
        );
      })}
    </div>
  );

  const searchBox = (
    <div className="relative">
      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
      <Input
        value={query}
        onChange={event => setQuery(event.target.value)}
        placeholder="Search products..."
        className="pl-9 pr-8"
      />
      {query && (
        <button
          type="button"
          onClick={() => setQuery('')}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          aria-label="Clear search"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(prev => !prev)}
        className="w-full flex items-center gap-2 px-3 py-2 border border-border bg-background rounded-md font-body text-sm text-foreground focus:outline-none focus:border-primary text-left"
      >
        {selected ? (
          <>
            {(() => {
              const img = selected.image || selected.images?.[0];
              return img ? (
                <img src={img} alt={selected.name} className="w-6 h-6 object-cover rounded-sm" loading="lazy" />
              ) : (
                <div className="w-6 h-6 rounded-sm bg-muted flex items-center justify-center text-[10px] text-muted-foreground">—</div>
              );
            })()}
            <span className="flex-1 truncate">{selected.name} — {selected.price} KWD</span>
          </>
        ) : (
          <span className="flex-1 text-muted-foreground">Select a product...</span>
        )}
        <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
      </button>
      {open && (
        <div className="absolute left-0 right-0 top-[calc(100%+0.5rem)] z-[80] rounded-md border border-border bg-popover text-popover-foreground shadow-lg">
        <div className="p-2 border-b border-border">
          {searchBox}
        </div>
        <div
          className="max-h-64 overflow-y-auto overscroll-contain touch-pan-y [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:[scrollbar-width:auto] sm:[&::-webkit-scrollbar]:block"
          style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-y' } as any}
        >
          {productList()}
        </div>
        </div>
      )}
    </div>
  );
};

interface AddOrderDialogProps {
  order?: DbOrder;
  trigger?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

const AddOrderDialog = ({ order, trigger, open: controlledOpen, onOpenChange }: AddOrderDialogProps) => {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = (v: boolean) => { onOpenChange ? onOpenChange(v) : setInternalOpen(v); };

  const isEdit = !!order;
  const addOrder = useAddOrder();
  const updateOrder = useUpdateOrder();
  const { data: products = [] } = useProducts();
  const { data: shippingMethods = [] } = useShippingMethods(true);
  const { data: allVariations = [] } = useAllProductVariations();
  const queryClient = useQueryClient();

  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<OrderItem[]>([{ productId: '', productName: '', size: '', color: '', quantity: 1, price: 0 }]);
  const [shippingMethodId, setShippingMethodId] = useState<string>('');
  const [deliveryCharge, setDeliveryCharge] = useState<number>(0);
  const [status, setStatus] = useState<string>('pending');
  const [paymentMethod, setPaymentMethod] = useState<string>('cod');

  const resetForm = () => {
    setCustomerName('');
    setCustomerEmail('');
    setCustomerPhone('');
    setShippingAddress('');
    setNotes('');
    setItems([{ productId: '', productName: '', size: '', color: '', quantity: 1, price: 0 }]);
    setShippingMethodId('');
    setDeliveryCharge(0);
    setStatus('pending');
    setPaymentMethod('cod');
  };

  // Hydrate when editing
  useEffect(() => {
    if (!open) return;
    if (order) {
      setCustomerName(order.customer_name || '');
      setCustomerEmail(order.customer_email || '');
      setCustomerPhone(order.customer_phone || '');
      setShippingAddress(order.shipping_address || '');
      setNotes(order.notes || '');
      setStatus(order.status || 'pending');
      setPaymentMethod(order.payment_method || 'cod');
      const orderItems = ((order.items as any[]) || []).map(i => ({
        productId: i.productId || '',
        productName: i.productName || i.product_name || i.name || '',
        size: i.size === null || i.size === undefined ? '' : String(i.size),
        color: i.color || '',
        quantity: Number(i.quantity) || 1,
        price: Number(i.price) || 0,
      }));
      setItems(orderItems.length ? orderItems : [{ productId: '', productName: '', size: '', color: '', quantity: 1, price: 0 }]);
      const subtotal = orderItems.reduce((s, i) => s + i.price * i.quantity, 0);
      setDeliveryCharge(Math.max(0, Number(order.total) - subtotal));
      setShippingMethodId('');
    } else {
      resetForm();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, order?.id]);

  const addItem = () => {
    setItems(prev => [...prev, { productId: '', productName: '', size: '', color: '', quantity: 1, price: 0 }]);
  };

  const removeItem = (index: number) => {
    setItems(prev => prev.filter((_, i) => i !== index));
  };

  const updateItem = (index: number, field: keyof OrderItem, value: string | number) => {
    setItems(prev => prev.map((item, i) => i === index ? { ...item, [field]: value } : item));
  };

  /** Sizes defined on the product's variations (t-shirts etc.), falling back to the legacy sizes array. */
  const sizeOptionsFor = (productId: string) => {
    const fromVariations = Array.from(new Set(
      allVariations.filter(v => v.product_id === productId).map(v => String(v.size || '').trim()).filter(Boolean)
    ));
    if (fromVariations.length > 0) return fromVariations;
    const product = products.find(p => p.id === productId);
    return ((product?.sizes as any[]) || []).map(s => String(s));
  };

  const selectProduct = (index: number, productId: string) => {
    const product = products.find(p => p.id === productId);
    if (product) {
      const sizes = sizeOptionsFor(productId);
      setItems(prev => prev.map((item, i) => i === index ? {
        ...item,
        productId: product.id,
        productName: product.name,
        price: product.price,
        color: product.colors?.[0] || '',
        size: sizes[0] || '',
      } : item));
    } else {
      setItems(prev => prev.map((item, i) => i === index ? { ...item, productId: '', productName: '' } : item));
    }
  };

  const itemsSubtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const total = itemsSubtotal + (Number(deliveryCharge) || 0);
  const selectedShipping = shippingMethods.find(s => s.id === shippingMethodId);

  const handleSubmit = async () => {
    if (!customerName.trim() || !customerPhone.trim() || !shippingAddress.trim()) {
      toast.error('Please fill in customer name, phone, and address');
      return;
    }
    if (items.length === 0 || items.some(i => !i.productName.trim())) {
      toast.error('Please add at least one item with a product name');
      return;
    }

    const composedNotes = `${notes || ''}${selectedShipping ? `\nShipping: ${selectedShipping.name} (${deliveryCharge === 0 ? 'Free' : deliveryCharge + ' KWD'})` : (deliveryCharge > 0 && !isEdit ? `\nDelivery Charge: ${deliveryCharge} KWD` : '')}`.trim();
    const orderItems = items.map(item => ({
      productId: item.productId,
      productName: item.productName,
      size: item.size,
      color: item.color,
      quantity: item.quantity,
      price: item.price,
    }));

    try {
      if (status !== 'cancelled') {
        const restoreItems = isEdit && order?.status !== 'cancelled' ? orderItemsToStockItems(order.items) : [];
        const stockIssues = await getStockAvailabilityIssues(orderItems, restoreItems);
        if (stockIssues.length > 0) {
          toast.error(`Out of stock:\n${stockIssues.join('\n')}`);
          return;
        }
      }

      if (isEdit && order) {
        await updateOrder.mutateAsync({
          id: order.id,
          customer_name: customerName,
          customer_email: customerEmail || '',
          customer_phone: customerPhone,
          shipping_address: shippingAddress,
          notes: composedNotes,
          items: orderItems as any,
          total,
          status,
          payment_method: paymentMethod,
        });
        queryClient.invalidateQueries({ queryKey: ['orders'] });
        toast.success(`Order ${order.order_number} updated`);
      } else {
        const orderNumber = `ORD-${Date.now().toString(36).toUpperCase()}`;
        const { data: authData } = await supabase.auth.getUser();
        const adminEmail = authData?.user?.email || 'admin';
        await addOrder.mutateAsync({
          order_number: orderNumber,
          customer_name: customerName,
          customer_email: customerEmail || '',
          customer_phone: customerPhone,
          shipping_address: shippingAddress,
          notes: composedNotes,
          items: orderItems as any,
          total,
          status,
          payment_method: paymentMethod,
          source: 'Admin',
          source_details: { created_by: adminEmail } as any,
        } as any);
        queryClient.invalidateQueries({ queryKey: ['products'] });
        queryClient.invalidateQueries({ queryKey: ['product-variations'] });
        toast.success(`Order ${orderNumber} created successfully`);
        resetForm();
      }
      setOpen(false);
    } catch {
      toast.error(isEdit ? 'Failed to update order' : 'Failed to create order');
    }
  };

  const isPending = addOrder.isPending || updateOrder.isPending;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger !== undefined ? (
        <DialogTrigger asChild>{trigger}</DialogTrigger>
      ) : !isEdit && controlledOpen === undefined ? (
        <DialogTrigger asChild>
          <Button className="gap-2">
            <PackagePlus className="h-4 w-4" /> Add Order
          </Button>
        </DialogTrigger>
      ) : null}
      <DialogContent className="max-w-2xl w-screen sm:w-full h-[100dvh] sm:h-auto sm:max-h-[90vh] overflow-y-auto overscroll-contain p-4 sm:p-6 rounded-none sm:rounded-lg top-0 left-0 translate-x-0 translate-y-0 sm:top-1/2 sm:left-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2" style={{ WebkitOverflowScrolling: 'touch' } as any}>
        <DialogHeader>
          <DialogTitle className="font-heading text-xl font-bold uppercase tracking-wider">
            {isEdit ? `Edit Order ${order?.order_number}` : 'Create New Order'}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-6 mt-4">
          {/* Customer Info */}
          <div>
            <h3 className="font-heading text-sm font-bold uppercase tracking-wider text-muted-foreground mb-3">Customer Information</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label className="font-body text-xs">Name *</Label>
                <Input value={customerName} onChange={e => setCustomerName(e.target.value)} placeholder="Customer name" />
              </div>
              <div>
                <Label className="font-body text-xs">Phone *</Label>
                <Input value={customerPhone} onChange={e => setCustomerPhone(e.target.value)} placeholder="+965..." />
              </div>
              <div>
                <Label className="font-body text-xs">Email</Label>
                <Input value={customerEmail} onChange={e => setCustomerEmail(e.target.value)} placeholder="email@example.com" />
              </div>
              <div>
                <Label className="font-body text-xs">Shipping Address *</Label>
                <Input value={shippingAddress} onChange={e => setShippingAddress(e.target.value)} placeholder="Block, Street, Area" />
              </div>
            </div>
            <div className="mt-3">
              <CustomerHistoryCard
                phone={customerPhone}
                excludeOrderId={order?.id}
                productIds={items.map(i => i.productId).filter(Boolean)}
                referenceTime={order?.created_at}
              />
            </div>
          </div>

          {/* Special Note */}
          <div>
            <h3 className="font-heading text-sm font-bold uppercase tracking-wider text-muted-foreground mb-3">
              Special Note <span className="text-muted-foreground/60 normal-case font-normal">(optional)</span>
            </h3>
            <Textarea
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Add any special instructions, gift message, delivery preferences, or internal notes..."
              rows={3}
              className="resize-y"
            />
          </div>

          {/* Status & Payment */}
          <div>
            <h3 className="font-heading text-sm font-bold uppercase tracking-wider text-muted-foreground mb-3">Status & Payment</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label className="font-body text-xs">Status</Label>
                <select
                  value={status}
                  onChange={e => setStatus(e.target.value)}
                  className="w-full px-3 py-2 border border-border bg-background rounded-md font-body text-sm text-foreground focus:outline-none focus:border-primary"
                >
                  {statuses.map(s => {
                    // Cancelling needs a reason, which is asked from the order's status menu.
                    const locked = s === 'cancelled' && order?.status !== 'cancelled';
                    return <option key={s} value={s} disabled={locked}>{s.charAt(0).toUpperCase() + s.slice(1)}{locked ? ' — use the status menu on the order' : ''}</option>;
                  })}
                </select>
              </div>
              <div>
                <Label className="font-body text-xs">Payment Method</Label>
                <select
                  value={paymentMethod}
                  onChange={e => setPaymentMethod(e.target.value)}
                  className="w-full px-3 py-2 border border-border bg-background rounded-md font-body text-sm text-foreground focus:outline-none focus:border-primary"
                >
                  {paymentMethods.map(p => <option key={p} value={p}>{p.toUpperCase()}</option>)}
                </select>
              </div>
            </div>
          </div>

          {/* Items */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-heading text-sm font-bold uppercase tracking-wider text-muted-foreground">Order Items</h3>
              <Button variant="outline" size="sm" onClick={addItem} className="gap-1.5">
                <Plus className="h-3.5 w-3.5" /> Add Item
              </Button>
            </div>

            <div className="space-y-3">
              {items.map((item, index) => (
                <div key={index} className="border border-border rounded-lg p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-body text-xs font-semibold text-muted-foreground">Item {index + 1}</span>
                    {items.length > 1 && (
                      <Button variant="ghost" size="sm" onClick={() => removeItem(index)} className="h-7 w-7 p-0 text-destructive">
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                  <div>
                    <Label className="font-body text-xs">Product *</Label>
                    <ProductPicker
                      products={products.filter(p => p.is_active)}
                      selectedId={item.productId}
                      onSelect={pid => selectProduct(index, pid)}
                    />
                    {item.productName && !item.productId && (
                      <p className="font-body text-xs text-muted-foreground mt-1">Current: {item.productName}</p>
                    )}
                    {item.productId && (() => {
                      const p = products.find(pr => pr.id === item.productId);
                      if (!p) return null;
                      const img = p.image || p.images?.[0] || '';
                      return (
                        <div className="mt-2 flex items-center gap-3 p-2 border border-border rounded-md bg-muted/30">
                          {img ? (
                            <img src={img} alt={p.name} className="w-14 h-14 object-cover rounded-md border border-border" loading="lazy" />
                          ) : (
                            <div className="w-14 h-14 rounded-md border border-border bg-muted flex items-center justify-center text-muted-foreground text-xs">No img</div>
                          )}
                          <div className="flex-1 min-w-0">
                            <p className="font-body text-sm font-semibold text-foreground truncate">{p.name}</p>
                            <p className="font-body text-xs text-muted-foreground truncate">{p.brand} · {p.price} KWD</p>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    <div>
                      <Label className="font-body text-xs">Size</Label>
                      {(() => {
                        const opts = item.productId ? sizeOptionsFor(item.productId) : [];
                        if (opts.length === 0) {
                          return <Input value={item.size} onChange={e => updateItem(index, 'size', e.target.value)} placeholder="e.g. M or 42" />;
                        }
                        return (
                          <select
                            value={String(item.size)}
                            onChange={e => updateItem(index, 'size', e.target.value)}
                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                          >
                            <option value="">Select</option>
                            {opts.map(s => <option key={s} value={s}>{s}</option>)}
                            {item.size && !opts.includes(String(item.size)) && (
                              <option value={String(item.size)}>{String(item.size)}</option>
                            )}
                          </select>
                        );
                      })()}
                    </div>
                    <div>
                      <Label className="font-body text-xs">Color</Label>
                      <Input value={item.color} onChange={e => updateItem(index, 'color', e.target.value)} />
                    </div>
                    <div>
                      <Label className="font-body text-xs">Qty</Label>
                      <Input type="number" min={1} value={item.quantity} onChange={e => updateItem(index, 'quantity', Math.max(1, Number(e.target.value)))} />
                    </div>
                    <div>
                      <Label className="font-body text-xs">Price</Label>
                      <Input type="number" step="0.5" value={item.price} onChange={e => updateItem(index, 'price', Number(e.target.value))} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Delivery Charge */}
          <div>
            <h3 className="font-heading text-sm font-bold uppercase tracking-wider text-muted-foreground mb-3">Delivery Charge</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label className="font-body text-xs">Shipping Method</Label>
                <select
                  value={shippingMethodId}
                  onChange={e => {
                    const id = e.target.value;
                    setShippingMethodId(id);
                    const m = shippingMethods.find(s => s.id === id);
                    if (m) setDeliveryCharge(Number(m.charge) || 0);
                    else setDeliveryCharge(0);
                  }}
                  className="w-full px-3 py-2 border border-border bg-background rounded-md font-body text-sm text-foreground focus:outline-none focus:border-primary"
                >
                  <option value="">Custom / None</option>
                  {shippingMethods.map(m => (
                    <option key={m.id} value={m.id}>{m.name} - {Number(m.charge) === 0 ? 'Free' : `${Number(m.charge).toFixed(3)} KWD`}{m.area_zone ? ` (${m.area_zone})` : ''}</option>
                  ))}
                </select>
              </div>
              <div>
                <Label className="font-body text-xs">Charge (KWD)</Label>
                <Input type="number" step="0.5" min={0} value={deliveryCharge} onChange={e => setDeliveryCharge(Math.max(0, Number(e.target.value)))} />
              </div>
            </div>
          </div>

          {/* Total & Submit */}
          <div className="flex items-center justify-between pt-4 border-t border-border">
            <div className="space-y-0.5">
              <div className="font-body text-xs text-muted-foreground">
                Subtotal: {itemsSubtotal.toFixed(3)} KWD · Delivery: {deliveryCharge === 0 ? 'Free' : `${Number(deliveryCharge).toFixed(3)} KWD`}
              </div>
              <div>
                <span className="font-heading text-lg font-bold text-foreground">Total: </span>
                <span className="font-heading text-lg font-bold text-primary">{total.toFixed(3)} KWD</span>
              </div>
            </div>
            <Button onClick={handleSubmit} disabled={isPending} className="gap-2">
              {isPending ? (isEdit ? 'Saving...' : 'Creating...') : (isEdit ? 'Save Changes' : 'Create Order')}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default AddOrderDialog;

import { useState, useMemo, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useOrders } from '@/hooks/useDatabase';
import { Search, Phone, User, Package, CheckCircle2, XCircle, Clock, Truck, MapPin, ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';

const statusIcons: Record<string, any> = {
  pending: Clock,
  confirmed: CheckCircle2,
  shipped: Truck,
  delivered: CheckCircle2,
  cancelled: XCircle,
  undelivered: XCircle,
};

const statusColors: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-700',
  confirmed: 'bg-blue-100 text-blue-700',
  shipped: 'bg-purple-100 text-purple-700',
  delivered: 'bg-green-100 text-green-700',
  cancelled: 'bg-red-100 text-red-700',
  undelivered: 'bg-rose-100 text-rose-700',
  no_response_1day: 'bg-orange-100 text-orange-700',
};

const sanitize = (p: string) => (p || '').replace(/\D/g, '');

const CustomerLookupPage = () => {
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState(params.get('phone') || '');
  const { data: orders = [], isLoading } = useOrders();

  useEffect(() => {
    const p = params.get('phone');
    if (p && p !== query) setQuery(p);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const matched = useMemo(() => {
    const q = sanitize(query);
    if (q.length < 3) return [];
    return orders.filter(o => sanitize(o.customer_phone).includes(q));
  }, [orders, query]);

  const stats = useMemo(() => {
    const delivered = matched.filter(o => o.status === 'delivered').length;
    const cancelled = matched.filter(o => o.status === 'cancelled').length;
    const pending = matched.filter(o => ['pending', 'confirmed', 'shipped'].includes(o.status)).length;
    const totalSpent = matched.filter(o => o.status === 'delivered').reduce((s, o) => s + Number(o.total || 0), 0);
    return { delivered, cancelled, pending, totalSpent, total: matched.length };
  }, [matched]);

  const customer = matched[0];

  const onSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setParams(query ? { phone: query } : {});
  };

  return (
    <div>
      <div className="mb-8">
        <h1 className="font-heading text-3xl font-bold uppercase tracking-wider text-foreground">Customer Lookup</h1>
        <p className="font-body text-sm text-muted-foreground mt-1">Search a customer by phone number — see delivered orders, cancellations & notes.</p>
      </div>

      <form onSubmit={onSearch} className="mb-6 flex gap-2">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            type="tel"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Enter phone number (e.g. 96599...)"
            className="w-full pl-10 pr-4 py-2.5 border border-border bg-background rounded-md font-body text-sm text-foreground focus:outline-none focus:border-primary"
            autoFocus
          />
        </div>
        <Button type="submit">Search</Button>
      </form>

      {isLoading ? (
        <p className="text-center py-10 text-muted-foreground">Loading...</p>
      ) : sanitize(query).length < 3 ? (
        <div className="text-center py-20 bg-card border border-border rounded-lg">
          <Phone className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
          <p className="font-heading text-xl uppercase font-bold mb-2 text-foreground">Search a Customer</p>
          <p className="font-body text-sm text-muted-foreground">Enter at least 3 digits of a phone number</p>
        </div>
      ) : matched.length === 0 ? (
        <div className="text-center py-20 bg-card border border-border rounded-lg">
          <p className="font-heading text-xl uppercase font-bold mb-2 text-foreground">No Orders Found</p>
          <p className="font-body text-sm text-muted-foreground">No customer has placed an order with that phone</p>
        </div>
      ) : (
        <>
          {/* Customer Summary */}
          <div className="bg-card border border-border rounded-lg p-6 mb-6">
            <div className="flex items-start justify-between flex-wrap gap-4">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 bg-primary/10 rounded-full flex items-center justify-center font-heading font-bold text-primary text-xl">
                  {customer?.customer_name?.charAt(0) || '?'}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <User className="w-4 h-4 text-muted-foreground" />
                    <p className="font-heading text-xl font-bold text-foreground">{customer?.customer_name}</p>
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <Phone className="w-3.5 h-3.5 text-muted-foreground" />
                    <a href={`tel:${customer?.customer_phone}`} className="font-body text-sm text-primary hover:underline">{customer?.customer_phone}</a>
                  </div>
                  {customer?.shipping_address && (
                    <div className="flex items-start gap-2 mt-1">
                      <MapPin className="w-3.5 h-3.5 text-muted-foreground mt-0.5" />
                      <p className="font-body text-xs text-muted-foreground">{customer.shipping_address}</p>
                    </div>
                  )}
                </div>
              </div>
              <a
                href={`https://wa.me/${sanitize(customer?.customer_phone || '')}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Button variant="outline" className="gap-1.5 text-green-700 border-green-600/40 hover:bg-green-50">
                  WhatsApp
                </Button>
              </a>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mt-6">
              <div className="border border-border rounded-md p-3 bg-background text-center">
                <p className="font-body text-[10px] uppercase text-muted-foreground">Total Orders</p>
                <p className="font-heading text-2xl font-bold text-foreground">{stats.total}</p>
              </div>
              <div className="border border-green-200 rounded-md p-3 bg-green-50 text-center">
                <p className="font-body text-[10px] uppercase text-green-700">Delivered</p>
                <p className="font-heading text-2xl font-bold text-green-700">{stats.delivered}</p>
              </div>
              <div className="border border-amber-200 rounded-md p-3 bg-amber-50 text-center">
                <p className="font-body text-[10px] uppercase text-amber-700">In Progress</p>
                <p className="font-heading text-2xl font-bold text-amber-700">{stats.pending}</p>
              </div>
              <div className="border border-red-200 rounded-md p-3 bg-red-50 text-center">
                <p className="font-body text-[10px] uppercase text-red-700">Cancelled</p>
                <p className="font-heading text-2xl font-bold text-red-700">{stats.cancelled}</p>
              </div>
              <div className="border border-primary/30 rounded-md p-3 bg-primary/5 text-center">
                <p className="font-body text-[10px] uppercase text-primary">Total Spent</p>
                <p className="font-heading text-2xl font-bold text-primary">{stats.totalSpent.toFixed(2)}</p>
                <p className="font-body text-[10px] text-muted-foreground">KWD (delivered)</p>
              </div>
            </div>
          </div>

          {/* Orders list */}
          <h2 className="font-heading text-sm font-bold uppercase tracking-wider text-foreground mb-3">Order History</h2>
          <div className="space-y-3">
            {matched.map(o => {
              const Icon = statusIcons[o.status] || Package;
              const items = (o.items as any[]) || [];
              return (
                <div key={o.id} className="bg-card border border-border rounded-lg p-4">
                  <div className="flex items-start justify-between gap-4 flex-wrap">
                    <div className="flex items-start gap-3">
                      <div className={`p-2 rounded-full ${statusColors[o.status] || ''}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <Link to={`/admin/orders/${o.id}`} className="font-heading text-base font-bold uppercase text-primary hover:underline">
                            {o.order_number}
                          </Link>
                          <span className={`px-2 py-0.5 text-[10px] font-body font-bold rounded-full uppercase ${statusColors[o.status] || ''}`}>
                            {o.status.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <p className="font-body text-xs text-muted-foreground mt-0.5">
                          {new Date(o.created_at).toLocaleString()} · {items.length} item{items.length === 1 ? '' : 's'}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-heading text-lg font-bold text-foreground">{Number(o.total).toFixed(2)} KWD</p>
                      <Link to={`/admin/orders/${o.id}`} className="font-body text-xs text-primary hover:underline inline-flex items-center gap-1">
                        View <ExternalLink className="w-3 h-3" />
                      </Link>
                    </div>
                  </div>

                  {o.status === 'cancelled' && (o as any).cancellation_note && (
                    <div className="mt-3 p-3 rounded-md border border-red-200 bg-red-50">
                      <p className="font-body text-[10px] uppercase tracking-wider text-red-700 font-bold">Cancellation Reason</p>
                      <p className="font-body text-sm text-red-900 mt-0.5">{(o as any).cancellation_note}</p>
                      {(o as any).cancelled_by_email && (
                        <p className="font-body text-[10px] text-red-700/80 mt-1">
                          By {(o as any).cancelled_by_email}
                          {(o as any).cancelled_at && ` · ${new Date((o as any).cancelled_at).toLocaleString()}`}
                        </p>
                      )}
                    </div>
                  )}

                  {items.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-border space-y-1">
                      {items.map((it: any, i: number) => (
                        <p key={i} className="font-body text-xs text-muted-foreground">
                          • {it.productName} {it.size && `(Size ${it.size}`}{it.color && `, ${it.color}`}{it.size && ')'} × {it.quantity}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};

export default CustomerLookupPage;

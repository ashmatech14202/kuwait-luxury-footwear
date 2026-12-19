import { useState, useMemo, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useOrders, useUpdateOrderStatus, useDeleteOrder, useUpdateOrder } from '@/hooks/useDatabase';
import { toast } from 'sonner';
import { printInvoice, printCourierSlip, printBulkCourierSlips } from '@/components/admin/InvoicePrint';
import { Printer, Truck, Trash2, Eye, Pencil, MessageCircle, Wallet, PackageCheck, XCircle, Download } from 'lucide-react';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import AddOrderDialog from '@/components/admin/AddOrderDialog';
import SendWhatsAppDialog from '@/components/admin/SendWhatsAppDialog';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { fetchCampaignNames, orderCampaignLabel } from '@/lib/ads-report';
import { callAssignRole } from '@/lib/assign-role';
import { useQuery } from '@tanstack/react-query';
import { findActiveDriver, type ActiveDriver } from '@/lib/active-drivers';
import { logActivity } from '@/lib/activity-log';
import CheckoutLeadsManager from './CheckoutLeadsManager';
import { useCheckoutLeads } from '@/hooks/useCheckoutLeads';
import { formatDistanceToNow } from 'date-fns';
import OutcomeReasonDialog, { type OutcomeAction } from '@/components/admin/bi/OutcomeReasonDialog';
import VerificationControl from '@/components/admin/bi/VerificationControl';
const statusColors: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-700',
  confirmed: 'bg-blue-100 text-blue-700',
  shipped: 'bg-purple-100 text-purple-700',
  delivered: 'bg-green-100 text-green-700',
  undelivered: 'bg-rose-100 text-rose-700',
  cancelled: 'bg-red-100 text-red-700',
  no_response_1day: 'bg-orange-100 text-orange-700',
};

const statuses = ['pending', 'confirmed', 'shipped', 'delivered', 'undelivered', 'cancelled', 'no_response_1day'];

const PAGE_SIZE = 30;

const OrdersManager = () => {
  const { data: orders = [], isLoading } = useOrders();
  const { data: leads = [] } = useCheckoutLeads();
  const updateStatus = useUpdateOrderStatus();
  const updateOrder = useUpdateOrder();
  const deleteOrder = useDeleteOrder();
  const { isDriver, isAdmin, user, hasPermission } = useAdminAuth();
  const driverOnly = isDriver && !isAdmin;
  const { data: campaignNames } = useQuery({
    queryKey: ['ad-campaign-names'],
    queryFn: fetchCampaignNames,
    enabled: !driverOnly && (isAdmin || hasPermission('orders')),
    staleTime: 15 * 60_000,
    retry: false,
  });
  const [view, setView] = useState<'orders' | 'leads'>('orders');
  const [outcomeDialog, setOutcomeDialog] = useState<{ order: any; action: OutcomeAction } | null>(null);
  const [statusFilter, setStatusFilter] = useState(driverOnly ? 'shipped' : 'all');
  const [phoneQuery, setPhoneQuery] = useState('');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'yesterday' | '7d' | '30d' | 'custom'>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const { data: drivers = [] } = useQuery<ActiveDriver[]>({
    queryKey: ['active-drivers', user?.id],
    enabled: !driverOnly && !!user,
    queryFn: async () => {
      const { data, error } = await callAssignRole({ action: 'list_drivers' });
      if (error) throw error;
      return data?.drivers || [];
    },
    staleTime: 0,
    refetchInterval: 30_000,
    refetchOnWindowFocus: 'always',
  });
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const toggleSelect = (id: string) => setSelectedIds(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const clearSelection = () => setSelectedIds(new Set());

  const filtered = useMemo(() => {
    if (driverOnly) {
      const myEmail = user?.email?.toLowerCase();
      return orders.filter(o => {
        const assigned = ((o as any).assigned_driver_email || '').toLowerCase();
        if (assigned !== myEmail) return false;
        // Driver stays "locked" on the order until cash collected (delivered) OR products returned (undelivered)
        if (o.status === 'shipped') return true;
        if (o.status === 'delivered' && !(o as any).cash_collected) return true;
        if (o.status === 'undelivered' && !(o as any).products_returned) return true;
        return false;
      });
    }
    let list = statusFilter === 'all' ? orders : orders.filter(o => o.status === statusFilter);
    const q = phoneQuery.replace(/\D/g, '');
    if (q.length >= 3) {
      list = list.filter(o => (o.customer_phone || '').replace(/\D/g, '').includes(q));
    }
    if (dateFilter !== 'all') {
      const now = new Date();
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      let from: Date | null = null;
      let to: Date | null = null;
      if (dateFilter === 'today') { from = startOfToday; }
      else if (dateFilter === 'yesterday') { from = new Date(startOfToday.getTime() - 86400000); to = startOfToday; }
      else if (dateFilter === '7d') { from = new Date(startOfToday.getTime() - 7 * 86400000); }
      else if (dateFilter === '30d') { from = new Date(startOfToday.getTime() - 30 * 86400000); }
      else if (dateFilter === 'custom') {
        if (dateFrom) from = new Date(dateFrom);
        if (dateTo) to = new Date(dateTo + 'T23:59:59');
      }
      list = list.filter(o => {
        const d = new Date(o.created_at);
        if (from && d < from) return false;
        if (to && d > to) return false;
        return true;
      });
    }
    return list;
  }, [orders, statusFilter, driverOnly, user?.email, phoneQuery, dateFilter, dateFrom, dateTo]);

  // ---- Pagination: 30 orders per page ----
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  useEffect(() => { setPage(1); }, [statusFilter, phoneQuery, dateFilter, dateFrom, dateTo, view]);
  useEffect(() => { if (page > totalPages) setPage(totalPages); }, [page, totalPages]);
  const paged = useMemo(
    () => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filtered, page]
  );


  // Per-driver settlement: only assigned orders that are not yet settled (cash collected / products returned)
  const driverSettlements = useMemo(() => {
    const map = new Map<string, { email: string; pendingCash: number; pendingReturn: number; outstanding: number; orders: number; commissionDue: number; commissionPaid: number }>();
    for (const o of orders) {
      const email = ((o as any).assigned_driver_email || '').toLowerCase();
      if (!email || (!driverOnly && !findActiveDriver(drivers, email))) continue;
      const commission = Number((o as any).driver_commission ?? 1) || 0;
      const isDelivered = o.status === 'delivered';
      const cashCollected = !!(o as any).cash_collected;
      const isPendingCash = isDelivered && !cashCollected;
      const isPendingReturn = o.status === 'undelivered' && !(o as any).products_returned;
      const isInTransit = o.status === 'shipped';
      const entry = map.get(email) || { email, pendingCash: 0, pendingReturn: 0, outstanding: 0, orders: 0, commissionDue: 0, commissionPaid: 0 };
      if (isDelivered && cashCollected) entry.commissionPaid += commission;
      if (isPendingCash) entry.commissionDue += commission;
      if (!isPendingCash && !isPendingReturn && !isInTransit) {
        map.set(email, entry);
        continue;
      }
      entry.orders += 1;
      if (isPendingCash) entry.pendingCash += Number(o.total) || 0;
      if (isPendingReturn) entry.pendingReturn += 1;
      if (isInTransit) entry.outstanding += Number(o.total) || 0;
      map.set(email, entry);
    }
    return Array.from(map.values()).sort((a, b) => b.pendingCash - a.pendingCash);
  }, [orders, drivers, driverOnly]);

  const mySettlement = useMemo(() => {
    if (!driverOnly) return null;
    const myEmail = user?.email?.toLowerCase();
    return driverSettlements.find(d => d.email === myEmail) || { email: myEmail || '', pendingCash: 0, pendingReturn: 0, outstanding: 0, orders: 0, commissionDue: 0, commissionPaid: 0 };
  }, [driverOnly, driverSettlements, user?.email]);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { all: orders.length };
    statuses.forEach(s => { counts[s] = orders.filter(o => o.status === s).length; });
    return counts;
  }, [orders]);

  const handleAssignDriver = async (id: string, email: string, currentCommission?: number) => {
    try {
      const commission = Number(currentCommission ?? 1) || 1;
      const profile = drivers.find(d => d.email?.toLowerCase() === email.toLowerCase());
      await updateOrder.mutateAsync({
        id,
        assigned_driver_email: email || null,
        assigned_at: email ? new Date().toISOString() : null,
        driver_commission: email ? commission : 1,
        driver_name: email ? (profile?.name || '') : '',
        driver_phone: email ? (profile?.phone || '') : '',
      } as any);
      toast.success(email ? `Assigned to ${profile?.name || email} · ${commission} KWD` : 'Driver cleared');
      logActivity({ action: email ? 'order.assign_driver' : 'order.unassign_driver', entity_type: 'order', entity_id: id, description: email ? `Assigned driver ${email} (${commission} KWD)` : 'Cleared driver', details: { driver: email, commission, name: profile?.name, phone: profile?.phone } });
    } catch { toast.error('Failed to assign driver'); }
  };

  const saveCommission = async (id: string, value: number, prev: number) => {
    if (!Number.isFinite(value) || value < 0) { toast.error('Invalid commission amount'); return; }
    if (value === prev) return;
    try {
      await updateOrder.mutateAsync({ id, driver_commission: value } as any);
      toast.success(`Commission set to ${value} KWD`);
      logActivity({ action: 'order.update_commission', entity_type: 'order', entity_id: id, description: `Commission set to ${value} KWD`, details: { commission: value } });
    } catch { toast.error('Failed to update commission'); }
  };

  const handleCashCollected = async (id: string) => {
    if (!window.confirm('Confirm cash has been collected from the driver for this order?')) return;
    try {
      await updateOrder.mutateAsync({
        id,
        cash_collected: true,
        cash_collected_at: new Date().toISOString(),
        cash_collected_by_email: user?.email ?? null,
      } as any);
      toast.success('Cash marked as collected');
      logActivity({ action: 'order.cash_collected', entity_type: 'order', entity_id: id, description: 'Cash collected from driver' });
    } catch { toast.error('Failed to update'); }
  };

  const handleProductsReturned = async (id: string) => {
    if (!window.confirm('Confirm undelivered products have been returned by the driver?')) return;
    try {
      await updateOrder.mutateAsync({
        id,
        products_returned: true,
        products_returned_at: new Date().toISOString(),
        products_returned_by_email: user?.email ?? null,
      } as any);
      toast.success('Products marked as returned');
      logActivity({ action: 'order.products_returned', entity_type: 'order', entity_id: id, description: 'Undelivered products returned' });
    } catch { toast.error('Failed to update'); }
  };

  const handleStatusChange = async (id: string, status: string) => {
    const target = orders.find(o => o.id === id);
    const current = target?.status;
    if (!target || current === status) return;
    // Cancelling or marking undelivered always asks for a reason (saved with who and when).
    if (status === 'cancelled' || status === 'undelivered') {
      setOutcomeDialog({ order: target, action: status });
      return;
    }
    const confirmed = window.confirm(`Are you sure you want to change status from "${current}" to "${status}"?`);
    if (!confirmed) return;
    try {
      await updateStatus.mutateAsync({ id, status });
      toast.success(`Order updated to ${status}`);
      logActivity({ action: 'order.status_change', entity_type: 'order', entity_id: id, description: `Status → ${status}`, details: { status } });
    } catch { toast.error('Failed to update'); }
  };

  const deliveredCountByPhone = useMemo(() => {
    const m = new Map<string, number>();
    for (const o of orders) {
      if (o.status === 'delivered') {
        const k = (o.customer_phone || '').replace(/\D/g, '');
        if (!k) continue;
        m.set(k, (m.get(k) || 0) + 1);
      }
    }
    return m;
  }, [orders]);

  const handleDelete = async (id: string, orderNumber: string) => {
    if (!window.confirm(`Are you sure you want to delete order ${orderNumber}?`)) return;
    try {
      await deleteOrder.mutateAsync(id);
      toast.success(`Order ${orderNumber} deleted`);
      logActivity({ action: 'order.delete', entity_type: 'order', entity_id: id, description: `Deleted order ${orderNumber}` });
    } catch { toast.error('Failed to delete order'); }
  };

  if (isLoading) return <p className="text-center py-10 text-muted-foreground">Loading orders...</p>;

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="font-heading text-3xl font-bold uppercase tracking-wider text-foreground">
            {driverOnly ? 'Shipped Orders' : 'Orders'}
          </h1>
          <p className="font-body text-sm text-muted-foreground mt-1">
            {driverOnly ? `${filtered.length} active deliveries assigned to you` : `${orders.length} total orders`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!driverOnly && <ExportDeliveredNumbers orders={orders as any} />}
          {!driverOnly && <AddOrderDialog />}
        </div>
      </div>


      {!driverOnly && (
        <div className="mb-6 flex gap-2 border-b border-border">
          <button
            onClick={() => setView('orders')}
            className={`px-4 py-2 font-body text-sm font-semibold uppercase tracking-wider transition-colors border-b-2 -mb-px ${
              view === 'orders' ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            Orders <span className="ml-1 text-xs opacity-70">({orders.length})</span>
          </button>
          <button
            onClick={() => setView('leads')}
            className={`px-4 py-2 font-body text-sm font-semibold uppercase tracking-wider transition-colors border-b-2 -mb-px ${
              view === 'leads' ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            Checkout Leads <span className="ml-1 text-xs opacity-70">({leads.length})</span>
          </button>
        </div>
      )}

      {view === 'leads' && !driverOnly ? (
        <CheckoutLeadsManager />
      ) : (
        <>
      {driverOnly && mySettlement && (
        <div className="mb-6 bg-card border border-border rounded-lg p-4">
          <h2 className="font-heading text-sm font-bold uppercase tracking-wider text-foreground mb-3">My Settlement</h2>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-center">
            <div className="border border-border rounded-md p-3 bg-background">
              <p className="font-body text-[10px] uppercase text-muted-foreground">In Transit</p>
              <p className="font-heading text-lg font-bold text-foreground">{mySettlement.outstanding.toFixed(2)}</p>
              <p className="font-body text-[10px] text-muted-foreground mt-1">KWD with you</p>
            </div>
            <div className="border border-border rounded-md p-3 bg-background">
              <p className="font-body text-[10px] uppercase text-muted-foreground">Cash to Hand Over</p>
              <p className="font-heading text-lg font-bold text-emerald-700">{mySettlement.pendingCash.toFixed(2)}</p>
              <p className="font-body text-[10px] text-muted-foreground mt-1">KWD owed to admin</p>
            </div>
            <div className="border border-border rounded-md p-3 bg-background">
              <p className="font-body text-[10px] uppercase text-muted-foreground">Returns Due</p>
              <p className="font-heading text-lg font-bold text-rose-700">{mySettlement.pendingReturn}</p>
              <p className="font-body text-[10px] text-muted-foreground mt-1">products to return</p>
            </div>
            <div className="border border-border rounded-md p-3 bg-background">
              <p className="font-body text-[10px] uppercase text-muted-foreground">Commission Due</p>
              <p className="font-heading text-lg font-bold text-amber-600">{mySettlement.commissionDue.toFixed(2)}</p>
              <p className="font-body text-[10px] text-muted-foreground mt-1">KWD pending</p>
            </div>
            <div className="border border-border rounded-md p-3 bg-background">
              <p className="font-body text-[10px] uppercase text-muted-foreground">Commission Paid</p>
              <p className="font-heading text-lg font-bold text-green-700">{mySettlement.commissionPaid.toFixed(2)}</p>
              <p className="font-body text-[10px] text-muted-foreground mt-1">KWD settled</p>
            </div>
          </div>
        </div>
      )}

      {!driverOnly && driverSettlements.length > 0 && (
        <div className="mb-6 bg-card border border-border rounded-lg p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-heading text-sm font-bold uppercase tracking-wider text-foreground">Driver Settlements</h2>
            <span className="font-body text-xs text-muted-foreground">Default commission 1 KWD/order — admin can override per order</span>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {driverSettlements.map(d => (
              <div key={d.email} className="border border-border rounded-md p-3 bg-background">
                <p className="font-body text-sm font-semibold text-foreground truncate">{d.email}</p>
                <div className="mt-2 grid grid-cols-5 gap-2 text-center">
                  <div>
                    <p className="font-body text-[10px] uppercase text-muted-foreground">Transit</p>
                    <p className="font-heading text-sm font-bold text-foreground">{d.outstanding.toFixed(2)}</p>
                  </div>
                  <div>
                    <p className="font-body text-[10px] uppercase text-muted-foreground">Cash Due</p>
                    <p className="font-heading text-sm font-bold text-emerald-700">{d.pendingCash.toFixed(2)}</p>
                  </div>
                  <div>
                    <p className="font-body text-[10px] uppercase text-muted-foreground">Returns</p>
                    <p className="font-heading text-sm font-bold text-rose-700">{d.pendingReturn}</p>
                  </div>
                  <div>
                    <p className="font-body text-[10px] uppercase text-muted-foreground">Comm Due</p>
                    <p className="font-heading text-sm font-bold text-amber-600">{d.commissionDue.toFixed(2)}</p>
                  </div>
                  <div>
                    <p className="font-body text-[10px] uppercase text-muted-foreground">Comm Paid</p>
                    <p className="font-heading text-sm font-bold text-green-700">{d.commissionPaid.toFixed(2)}</p>
                  </div>
                </div>
                <p className="font-body text-[10px] text-muted-foreground mt-2">{d.orders} open order{d.orders === 1 ? '' : 's'}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {!driverOnly && (
        <div className="mb-4 flex items-center gap-2 max-w-md">
          <div className="relative flex-1">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
            <input
              type="tel"
              value={phoneQuery}
              onChange={e => setPhoneQuery(e.target.value)}
              placeholder="Search by customer phone..."
              className="w-full pl-10 pr-4 py-2 border border-border bg-background rounded-md font-body text-sm text-foreground focus:outline-none focus:border-primary"
            />
          </div>
          {phoneQuery && (
            <button
              onClick={() => setPhoneQuery('')}
              className="px-3 py-2 text-xs font-body text-muted-foreground hover:text-foreground"
            >Clear</button>
          )}
          {phoneQuery.replace(/\D/g, '').length >= 3 && (
            <span className="font-body text-xs text-muted-foreground whitespace-nowrap">{filtered.length} match{filtered.length === 1 ? '' : 'es'}</span>
          )}
        </div>
      )}
      {!driverOnly && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <svg className="w-4 h-4 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
          {[
            { key: 'all', label: 'All Dates' },
            { key: 'today', label: 'Today' },
            { key: 'yesterday', label: 'Yesterday' },
            { key: '7d', label: 'Last 7 Days' },
            { key: '30d', label: 'Last 30 Days' },
            { key: 'custom', label: 'Custom' },
          ].map(f => (
            <button
              key={f.key}
              onClick={() => setDateFilter(f.key as any)}
              className={`px-3 py-1.5 text-xs font-body rounded-md transition-colors ${dateFilter === f.key ? 'bg-primary text-primary-foreground' : 'bg-card border border-border text-muted-foreground hover:text-foreground'}`}
            >{f.label}</button>
          ))}
          {dateFilter === 'custom' && (
            <div className="flex items-center gap-2">
              <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)}
                className="px-3 py-1.5 text-xs font-body border border-border bg-background rounded-md text-foreground focus:outline-none focus:border-primary" />
              <span className="text-xs text-muted-foreground">to</span>
              <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)}
                className="px-3 py-1.5 text-xs font-body border border-border bg-background rounded-md text-foreground focus:outline-none focus:border-primary" />
            </div>
          )}
          {dateFilter !== 'all' && (
            <span className="font-body text-xs text-muted-foreground whitespace-nowrap ml-auto">{filtered.length} order{filtered.length === 1 ? '' : 's'}</span>
          )}
        </div>
      )}
      {!driverOnly && (
        <div className="flex flex-wrap gap-2 mb-6">
          {['all', ...statuses].map(s => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`px-4 py-2 rounded-md font-body text-sm font-medium transition-colors ${
                statusFilter === s
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-card border border-border text-muted-foreground hover:text-foreground hover:border-primary/30'
              }`}
            >
              {s === 'all' ? 'All' : s.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())}
              <span className="ml-1.5 text-xs opacity-70">({statusCounts[s] || 0})</span>
            </button>
          ))}
        </div>
      )}

      <div className="space-y-4">
        {!driverOnly && filtered.length > 0 && (
          <div className="flex items-center justify-between gap-3 bg-card border border-border rounded-lg px-4 py-3 sticky top-2 z-10">
            <label className="flex items-center gap-2 cursor-pointer">
              <Checkbox
                checked={paged.length > 0 && paged.every(o => selectedIds.has(o.id))}
                onCheckedChange={(v) => {
                  if (v) setSelectedIds(new Set(paged.map(o => o.id)));
                  else clearSelection();
                }}
              />
              <span className="font-body text-sm text-foreground">
                {selectedIds.size > 0 ? `${selectedIds.size} selected` : 'Select all on this page'}
              </span>
            </label>
            {selectedIds.size > 0 && (
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" onClick={clearSelection}>Clear</Button>
                <Button
                  size="sm"
                  className="gap-1.5"
                  onClick={() => {
                    const selected = filtered.filter(o => selectedIds.has(o.id));
                    printBulkCourierSlips(selected);
                  }}
                >
                  <Printer className="h-3.5 w-3.5" /> Print {selectedIds.size} Slip{selectedIds.size === 1 ? '' : 's'} (10/A4)
                </Button>
              </div>
            )}
          </div>
        )}
        {paged.map(order => {
          const items = (order.items as any[]) || [];
          const activeDriver = findActiveDriver(drivers, (order as any).assigned_driver_email);
          return (
            <div key={order.id} className="bg-card border border-border p-6 rounded-lg hover:border-primary/20 transition-colors">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
                <div className="flex items-start gap-3">
                  {!driverOnly && (
                    <Checkbox
                      className="mt-1.5"
                      checked={selectedIds.has(order.id)}
                      onCheckedChange={() => toggleSelect(order.id)}
                    />
                  )}
                  <div>
                  <div className="flex items-center gap-3 flex-wrap">
                    <h3 className="font-heading text-lg font-bold uppercase text-foreground">{order.order_number}</h3>
                    <span className={`px-2 py-1 text-xs font-body font-bold rounded-full uppercase ${statusColors[order.status] || ''}`}>{order.status}</span>
                    {!driverOnly && (
                      <VerificationControl
                        orderId={order.id}
                        status={(order as any).verification_status}
                        note={(order as any).verification_note}
                        updatedBy={(order as any).verification_updated_by_email}
                        updatedAt={(order as any).verification_updated_at}
                      />
                    )}
                    {(() => {
                      const src = ((order as any).source || 'Direct') as string;
                      const s = src.toLowerCase();
                      const cls = s.includes('facebook') ? 'bg-blue-100 text-blue-700 border-blue-300'
                        : s.includes('instagram') ? 'bg-pink-100 text-pink-700 border-pink-300'
                        : s.includes('tiktok') ? 'bg-slate-900 text-white border-slate-900'
                        : s.includes('google') ? 'bg-emerald-100 text-emerald-700 border-emerald-300'
                        : s.includes('snapchat') ? 'bg-yellow-100 text-yellow-700 border-yellow-300'
                        : s === 'admin' ? 'bg-purple-100 text-purple-700 border-purple-300'
                        : 'bg-gray-100 text-gray-700 border-gray-300';
                      return (
                        <span className={`px-2 py-1 text-[10px] font-body font-bold rounded-full uppercase border ${cls}`} title={JSON.stringify((order as any).source_details || {})}>
                          {src}
                        </span>
                      );
                    })()}
                    {(() => {
                      if (driverOnly) return null;
                      const campaign = orderCampaignLabel((order as any).source_details, campaignNames);
                      if (!campaign) return null;
                      return (
                        <span
                          className={`px-2 py-1 text-[10px] font-body font-bold rounded-full border max-w-full truncate ${campaign.known ? 'bg-blue-50 text-blue-800 border-blue-300' : 'bg-gray-50 text-gray-600 border-gray-300'}`}
                          title={`Ad campaign: ${campaign.label}`}
                        >
                          📣 {campaign.label}
                        </span>
                      );
                    })()}
                  </div>
                  <p className="font-body text-sm text-muted-foreground mt-1" title={new Date(order.created_at).toLocaleString()}>
                    {formatDistanceToNow(new Date(order.created_at), { addSuffix: true })}
                  </p>
                  {!driverOnly && (order as any).status_updated_by_email && (
                    <p className="font-body text-xs text-muted-foreground mt-1">
                      Status changed by <span className="font-semibold text-foreground">{(order as any).status_updated_by_email}</span>
                      {(order as any).delivered_at && order.status === 'delivered' && (
                        <> · delivered {new Date((order as any).delivered_at).toLocaleString()}</>
                      )}
                    </p>
                  )}
                  {!driverOnly && activeDriver && (
                    <div className="flex items-center gap-2 flex-wrap mt-0.5">
                      <p className="font-body text-xs text-muted-foreground">
                        Driver: <span className="font-semibold text-foreground">{(order as any).assigned_driver_email}</span>
                        {(order as any).driver_name && ` · ${(order as any).driver_name}`}
                        {(order as any).driver_phone && ` · ${(order as any).driver_phone}`}
                      </p>
                      {(order as any).cash_collected ? (
                        <span className="px-2 py-0.5 rounded-full bg-green-100 text-green-700 text-[10px] font-bold uppercase">Cash Collected</span>
                      ) : order.status === 'delivered' ? (
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 text-[10px] font-bold uppercase">Cash Pending</span>
                      ) : null}
                      {order.status === 'undelivered' && ((order as any).products_returned ? (
                        <span className="px-2 py-0.5 rounded-full bg-green-100 text-green-700 text-[10px] font-bold uppercase">Products Returned</span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold uppercase">Return Pending</span>
                      ))}
                    </div>
                  )}
                </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {driverOnly ? (
                    <>
                      <Link to={`/admin/orders/${order.id}`}>
                        <Button variant="outline" size="sm" className="gap-1.5">
                          <Eye className="h-3.5 w-3.5" /> View
                        </Button>
                      </Link>
                      {order.status === 'shipped' && (
                        <>
                          <Button
                            size="sm"
                            onClick={() => handleStatusChange(order.id, 'delivered')}
                            className="gap-1.5 bg-green-600 hover:bg-green-700 text-white"
                          >
                            <PackageCheck className="h-3.5 w-3.5" /> Mark Delivered
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                                                            handleStatusChange(order.id, 'undelivered');
                            }}
                            className="gap-1.5 text-rose-700 border-rose-600/40 hover:bg-rose-50"
                          >
                            <XCircle className="h-3.5 w-3.5" /> Undelivered
                          </Button>
                        </>
                      )}
                    </>
                  ) : (
                    <>
                      <Link to={`/admin/orders/${order.id}`}>
                        <Button variant="outline" size="sm" className="gap-1.5">
                          <Eye className="h-3.5 w-3.5" /> View
                        </Button>
                      </Link>
                      <AddOrderDialog
                        order={order}
                        trigger={
                          <Button variant="outline" size="sm" className="gap-1.5">
                            <Pencil className="h-3.5 w-3.5" /> Edit
                          </Button>
                        }
                      />
                      <Button variant="outline" size="sm" onClick={() => printInvoice(order)} className="gap-1.5">
                        <Printer className="h-3.5 w-3.5" /> Invoice
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => printCourierSlip(order)} className="gap-1.5">
                        <Truck className="h-3.5 w-3.5" /> Courier Slip
                      </Button>
                      <SendWhatsAppDialog
                        order={order}
                        trigger={
                          <Button variant="outline" size="sm" className="gap-1.5 text-green-700 border-green-600/40 hover:bg-green-50">
                            <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                          </Button>
                        }
                      />
                      <div className="flex items-center gap-1.5 border border-border rounded-md bg-background pr-2 flex-wrap">
                        <select
                          value={activeDriver?.email || ''}
                          onChange={e => handleAssignDriver(order.id, e.target.value, (order as any).driver_commission)}
                          className="px-3 py-2 bg-transparent rounded-md font-body text-sm text-foreground focus:outline-none border-0"
                          title="Assign driver"
                        >
                          <option value="">— Assign driver —</option>
                          {drivers.map(d => (
                            <option key={d.email} value={d.email}>
                              {d.name ? `${d.name} (${d.email})` : d.email}
                            </option>
                          ))}
                        </select>
                        {activeDriver && (
                          <>
                            <span className="h-5 w-px bg-border hidden sm:block" />
                            <input
                              type="number"
                              step="0.001"
                              min="0"
                              defaultValue={Number((order as any).driver_commission ?? 1)}
                              key={`comm-${order.id}-${(order as any).driver_commission ?? 1}`}
                              onBlur={e => saveCommission(order.id, Number(e.target.value), Number((order as any).driver_commission ?? 1))}
                              onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                              className="w-20 px-2 py-1 bg-transparent text-sm font-body text-foreground focus:outline-none"
                              title="Driver commission (KWD)"
                            />
                            <span className="text-[10px] font-bold uppercase text-muted-foreground">KWD</span>
                          </>
                        )}
                      </div>
                      {order.status === 'delivered' && (order as any).assigned_driver_email && !(order as any).cash_collected && (
                        <Button
                          size="sm"
                          onClick={() => handleCashCollected(order.id)}
                          className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                          <Wallet className="h-3.5 w-3.5" /> Cash Collected
                        </Button>
                      )}
                      {order.status === 'undelivered' && (order as any).assigned_driver_email && !(order as any).products_returned && (
                        <Button
                          size="sm"
                          onClick={() => handleProductsReturned(order.id)}
                          className="gap-1.5 bg-rose-600 hover:bg-rose-700 text-white"
                        >
                          <PackageCheck className="h-3.5 w-3.5" /> Products Returned
                        </Button>
                      )}
                      <select value={order.status} onChange={e => handleStatusChange(order.id, e.target.value)}
                        className="px-4 py-2 border border-border bg-background rounded-md font-body text-sm text-foreground focus:outline-none focus:border-primary">
                        {statuses.map(s => <option key={s} value={s}>{s.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())}</option>)}
                      </select>
                      <Button variant="destructive" size="sm" onClick={() => handleDelete(order.id, order.order_number)} className="gap-1.5">
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </>
                  )}
                </div>
              </div>
              {!driverOnly && (order as any).cancellation_note && order.status === 'cancelled' && (
                <div className="mb-3 p-3 rounded-md border border-red-200 bg-red-50">
                  <p className="font-body text-[10px] uppercase tracking-wider text-red-700 font-bold">Cancellation Reason</p>
                  <p className="font-body text-sm text-red-900 mt-0.5">{(order as any).cancellation_note}</p>
                  {(order as any).cancelled_by_email && (
                    <p className="font-body text-[10px] text-red-700/80 mt-1">By {(order as any).cancelled_by_email}{(order as any).cancelled_at && ` · ${new Date((order as any).cancelled_at).toLocaleString()}`}</p>
                  )}
                </div>
              )}
              {order.notes && (
                <div className="mb-3 p-3 rounded-md border border-amber-200 bg-amber-50">
                  <p className="font-body text-[10px] uppercase tracking-wider text-amber-700 font-bold">📝 Order Note {driverOnly ? '(for Driver)' : ''}</p>
                  <p className="font-body text-sm text-amber-900 mt-0.5 whitespace-pre-wrap">{order.notes}</p>
                </div>
              )}
              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <p className="font-body text-xs uppercase tracking-wider text-muted-foreground mb-2">Customer</p>
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-body text-sm font-semibold text-foreground">{order.customer_name}</p>
                    {(() => {
                      const count = deliveredCountByPhone.get((order.customer_phone || '').replace(/\D/g, '')) || 0;
                      if (count === 0) return null;
                      return (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold uppercase">
                          {count}× Delivered
                        </span>
                      );
                    })()}
                  </div>
                  {!driverOnly && <p className="font-body text-xs text-muted-foreground">{order.customer_email}</p>}
                  <p className="font-body text-xs text-muted-foreground flex items-center gap-2 flex-wrap">
                    {driverOnly ? (
                      <a href={`tel:${order.customer_phone}`} className="text-primary font-semibold">{order.customer_phone}</a>
                    ) : (
                      <Link to={`/admin/customer-lookup?phone=${encodeURIComponent(order.customer_phone || '')}`} className="text-primary hover:underline">{order.customer_phone}</Link>
                    )}
                    {(() => {
                      const digits = (order.customer_phone || '').replace(/\D/g, '');
                      if (!digits) return null;
                      const wa = digits.length === 8 ? `965${digits}` : digits;
                      const msg = encodeURIComponent(
                        `Hello ${order.customer_name || ''}, this is ${activeDriver?.name || 'your delivery driver'} from SRK Collection regarding order #${(order.order_number || order.id?.slice(0, 8) || '').toString()}. I'm on the way with your order.\n\n📍 *Please send your location.*\nYou can share your WhatsApp location or a Google Maps link so I can reach you easily.`
                      );
                      return (
                        <a
                          href={`https://wa.me/${wa}?text=${msg}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-green-500 hover:bg-green-600 text-white text-[10px] font-bold uppercase tracking-wider"
                        >
                          <svg viewBox="0 0 24 24" className="w-3 h-3 fill-current" aria-hidden="true"><path d="M20.52 3.48A11.94 11.94 0 0 0 12.01 0C5.4 0 .03 5.37.03 11.98c0 2.11.55 4.17 1.6 5.99L0 24l6.18-1.62a11.96 11.96 0 0 0 5.83 1.49h.01c6.61 0 11.98-5.37 11.98-11.98 0-3.2-1.25-6.21-3.48-8.41ZM12.02 21.3h-.01a9.9 9.9 0 0 1-5.05-1.38l-.36-.22-3.67.96.98-3.58-.23-.37a9.9 9.9 0 0 1-1.52-5.26c0-5.48 4.46-9.94 9.95-9.94 2.66 0 5.15 1.04 7.03 2.92a9.87 9.87 0 0 1 2.91 7.03c0 5.49-4.46 9.94-10.03 9.94Zm5.46-7.44c-.3-.15-1.77-.87-2.04-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51l-.57-.01c-.2 0-.52.07-.79.37s-1.04 1.02-1.04 2.48 1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.5 1.7.64.71.23 1.36.2 1.87.12.57-.08 1.77-.72 2.02-1.42.25-.7.25-1.3.17-1.42-.07-.13-.27-.2-.57-.35Z"/></svg>
                          WhatsApp
                        </a>
                      );
                    })()}
                  </p>
                  <p className="font-body text-xs text-muted-foreground mt-1">{order.shipping_address}</p>
                </div>
                <div>
                  <p className="font-body text-xs uppercase tracking-wider text-muted-foreground mb-2">Items</p>
                  {items.map((item: any, i: number) => (
                    <div key={i} className="flex justify-between font-body text-sm py-1 text-foreground">
                      <span>{item.productName} (Size {item.size}, {item.color}) x{item.quantity}</span>
                      <span className="font-semibold">{item.price * item.quantity} KWD</span>
                    </div>
                  ))}
                  <div className="flex justify-between font-heading text-base font-bold mt-2 pt-2 border-t border-border text-foreground">
                    <span>Total</span>
                    <span className="text-primary">{Number(order.total)} KWD</span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        {filtered.length > PAGE_SIZE && (
          <div className="flex items-center justify-between gap-3 flex-wrap bg-card border border-border rounded-lg px-4 py-3">
            <span className="font-body text-xs text-muted-foreground">
              Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length}
            </span>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" disabled={page === 1}
                onClick={() => { setPage(p => Math.max(1, p - 1)); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
                Previous
              </Button>
              <span className="font-body text-xs text-foreground">Page {page} / {totalPages}</span>
              <Button size="sm" variant="outline" disabled={page >= totalPages}
                onClick={() => { setPage(p => Math.min(totalPages, p + 1)); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
                Next
              </Button>
            </div>
          </div>
        )}
      </div>
      </>
      )}
      <OutcomeReasonDialog order={outcomeDialog?.order ?? null} action={outcomeDialog?.action ?? null} onClose={() => setOutcomeDialog(null)} />
    </div>
  );
};

// ==================== Export delivered numbers (Kuwait +965) ====================
function normalizeKuwaitNumber(raw: any): string | null {
  if (!raw) return null;
  let digits = String(raw).replace(/\D/g, '');
  if (!digits) return null;
  // strip country code variants
  if (digits.startsWith('00965')) digits = digits.slice(5);
  else if (digits.startsWith('965') && digits.length > 8) digits = digits.slice(3);
  // strip local trunk 0
  digits = digits.replace(/^0+/, '');
  if (digits.length !== 8) return null;
  return '965' + digits;
}

const ExportDeliveredNumbers = ({ orders }: { orders: any[] }) => {
  const deliveredNumbers = useMemo(() => {
    const map = new Map<string, { phone: string; name: string; count: number; last: string }>();
    (orders || []).forEach(o => {
      if (o.status !== 'delivered') return;
      const n = normalizeKuwaitNumber(o.customer_phone);
      if (!n) return;
      const existing = map.get(n);
      if (existing) {
        existing.count += 1;
        if (o.created_at > existing.last) existing.last = o.created_at;
      } else {
        map.set(n, { phone: n, name: o.customer_name || '', count: 1, last: o.created_at });
      }
    });
    return Array.from(map.values()).sort((a, b) => b.last.localeCompare(a.last));
  }, [orders]);

  const stamp = () => new Date().toISOString().slice(0, 10);

  const trigger = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const exportCSV = () => {
    const header = 'phone,name,orders_count,last_order';
    const rows = deliveredNumbers.map(r => `+${r.phone},"${(r.name || '').replace(/"/g, '""')}",${r.count},${r.last.slice(0, 10)}`);
    trigger([header, ...rows].join('\n'), `delivered-numbers-${stamp()}.csv`, 'text/csv');
    toast.success(`Exported ${deliveredNumbers.length} numbers as CSV`);
  };

  const exportFacebookCSV = () => {
    // Facebook Custom Audience: single column "phone" with country code, no +
    const content = ['phone', ...deliveredNumbers.map(r => r.phone)].join('\n');
    trigger(content, `facebook-audience-${stamp()}.csv`, 'text/csv');
    toast.success(`Exported ${deliveredNumbers.length} numbers for Facebook`);
  };

  const exportTXT = () => {
    const content = deliveredNumbers.map(r => `+${r.phone}`).join('\n');
    trigger(content, `delivered-numbers-${stamp()}.txt`, 'text/plain');
    toast.success(`Exported ${deliveredNumbers.length} numbers as TXT`);
  };

  const exportPDF = () => {
    const w = window.open('', '_blank');
    if (!w) { toast.error('Popup blocked'); return; }
    const rows = deliveredNumbers.map((r, i) =>
      `<tr><td>${i + 1}</td><td>+${r.phone}</td><td>${(r.name || '').replace(/</g, '&lt;')}</td><td>${r.count}</td><td>${r.last.slice(0, 10)}</td></tr>`
    ).join('');
    w.document.write(`<!doctype html><html><head><title>Delivered Numbers</title>
      <style>body{font-family:Arial,sans-serif;padding:24px;color:#111}h1{margin:0 0 4px}p{margin:0 0 16px;color:#555}table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #ddd;padding:6px 8px;text-align:left}th{background:#f3f4f6}@media print{@page{margin:12mm}}</style>
      </head><body>
      <h1>Delivered Customer Numbers</h1>
      <p>${deliveredNumbers.length} unique numbers · Kuwait (+965) · Generated ${new Date().toLocaleString()}</p>
      <table><thead><tr><th>#</th><th>Phone</th><th>Name</th><th>Orders</th><th>Last Order</th></tr></thead><tbody>${rows}</tbody></table>
      <script>window.onload=()=>{setTimeout(()=>window.print(),300)}</script>
      </body></html>`);
    w.document.close();
  };

  const copyAll = async () => {
    try {
      await navigator.clipboard.writeText(deliveredNumbers.map(r => `+${r.phone}`).join('\n'));
      toast.success(`Copied ${deliveredNumbers.length} numbers`);
    } catch { toast.error('Copy failed'); }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="gap-1.5">
          <Download className="h-4 w-4" /> Export Numbers ({deliveredNumbers.length})
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>Delivered customers · +965</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={exportFacebookCSV}>Facebook Custom Audience (CSV)</DropdownMenuItem>
        <DropdownMenuItem onClick={exportCSV}>Full CSV (phone, name, orders)</DropdownMenuItem>
        <DropdownMenuItem onClick={exportTXT}>Plain TXT (numbers only)</DropdownMenuItem>
        <DropdownMenuItem onClick={exportPDF}>PDF (print / save)</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={copyAll}>Copy all to clipboard</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default OrdersManager;

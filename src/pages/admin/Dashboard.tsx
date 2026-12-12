import { Link } from 'react-router-dom';
import { useMemo, useState } from 'react';
import { useOrders, useProducts } from '@/hooks/useDatabase';
import { useAdvertisingCosts } from '@/hooks/useAdvertisingCosts';
import { advertisingSummary } from '@/lib/advertising-cost';
import { useAllVariationsForProducts } from '@/hooks/useProductVariations';
import { Package, ShoppingCart, DollarSign, Clock, AlertTriangle, TrendingUp, Wallet, Truck, Megaphone, Calendar, Boxes, Tag } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';

import { getOrderCharges } from '@/lib/order-charges';
import { deliveredRevenue } from '@/lib/revenue';

const LOW_STOCK_THRESHOLD = 5;
const DRIVER_COST_PER_DELIVERED_ORDER = 1; // KWD paid to driver per delivered order
const BASE_DELIVERY_CHARGE = 1; // KWD base delivery cost; anything above this is extra profit

type RangePreset = 'today' | '7d' | '30d' | '90d' | 'all' | 'custom';

const Dashboard = () => {
  const { data: allOrders = [], isLoading: ordersLoading } = useOrders();
  const { data: products = [] } = useProducts();
  const { data: adEntries = [], isLoading: costsLoading, isError: costsError } = useAdvertisingCosts();
  const { data: allVariations = [] } = useAllVariationsForProducts(products.map(p => p.id));
  const adSummary = advertisingSummary(adEntries, allOrders);
  const kdCost = (amount: number | null, needsOrders = false) => costsLoading || (needsOrders && ordersLoading) ? 'Loading…' : costsError ? 'Unavailable' : amount === null ? 'Opening balance needed' : `${amount.toFixed(3)} KD`;

  // ===== Date range filter =====
  const today = new Date();
  const toISODate = (d: Date) => d.toISOString().slice(0, 10);
  const [preset, setPreset] = useState<RangePreset>('30d');
  const [fromDate, setFromDate] = useState<string>(toISODate(new Date(today.getTime() - 29 * 86400000)));
  const [toDate, setToDate] = useState<string>(toISODate(today));

  const applyPreset = (p: RangePreset) => {
    setPreset(p);
    const now = new Date();
    if (p === 'today') {
      setFromDate(toISODate(now));
      setToDate(toISODate(now));
    } else if (p === '7d') {
      setFromDate(toISODate(new Date(now.getTime() - 6 * 86400000)));
      setToDate(toISODate(now));
    } else if (p === '30d') {
      setFromDate(toISODate(new Date(now.getTime() - 29 * 86400000)));
      setToDate(toISODate(now));
    } else if (p === '90d') {
      setFromDate(toISODate(new Date(now.getTime() - 89 * 86400000)));
      setToDate(toISODate(now));
    } else if (p === 'all') {
      setFromDate('2000-01-01');
      setToDate(toISODate(now));
    }
  };

  const orders = useMemo(() => {
    const from = new Date(fromDate + 'T00:00:00').getTime();
    const to = new Date(toDate + 'T23:59:59').getTime();
    return allOrders.filter(o => {
      const t = new Date(o.created_at).getTime();
      return t >= from && t <= to;
    });
  }, [allOrders, fromDate, toDate]);

  // Status breakdown counts (filtered)
  const cancelledOrders = orders.filter(o => o.status === 'cancelled').length;
  const confirmedOrders = orders.filter(o => o.status === 'confirmed').length;
  const shippedOrders = orders.filter(o => o.status === 'shipped').length;



  // Build low-stock list: include variations under threshold, plus products with no variations whose own stock is low
  const productsWithVariations = new Set(allVariations.map(v => v.product_id));
  const lowStockVariations = allVariations
    .filter(v => v.stock <= LOW_STOCK_THRESHOLD)
    .map(v => {
      const p = products.find(pr => pr.id === v.product_id);
      return {
        key: v.id,
        productId: v.product_id,
        name: p?.name || 'Unknown',
        image: p?.image,
        label: `Size ${v.size}${v.color ? ` · ${v.color}` : ''}`,
        stock: v.stock,
      };
    });
  const lowStockProducts = products
    .filter(p => !productsWithVariations.has(p.id) && (p.stock ?? 0) <= LOW_STOCK_THRESHOLD)
    .map(p => ({
      key: p.id,
      productId: p.id,
      name: p.name,
      image: p.image,
      label: 'Total stock',
      stock: p.stock ?? 0,
    }));
  const lowStockItems = [...lowStockVariations, ...lowStockProducts].sort((a, b) => a.stock - b.stock);

  // Total Revenue = delivered orders only; cancelled (and undelivered) amounts never count
  const totalRevenue = deliveredRevenue(orders);
  const pendingOrders = orders.filter(o => o.status === 'pending').length;
  const deliveredOrders = orders.filter(o => o.status === 'delivered').length;
  // Lifetime (all-time) delivered orders — used for promotion cost per delivered order average
  const lifetimeDeliveredOrders = adSummary.delivered;

  // Lifetime pairs sold & non-cancelled orders (all-time) — for marketing cost per pair / per order
  const lifetimePairs = adSummary.pairs;
  const lifetimeOrders = adSummary.orders;

  // ===== Extra delivery charge profit (anything above the 1 KWD base delivery cost) =====
  const extraDelivery = (o: typeof allOrders[number]) =>
    Math.max(0, +(getOrderCharges(o as any).deliveryCharge - BASE_DELIVERY_CHARGE).toFixed(3));

  const lifetimeExtraEarned = allOrders
    .filter(o => o.status === 'delivered')
    .reduce((s, o) => s + extraDelivery(o), 0);
  const lifetimeExtraPending = allOrders
    .filter(o => o.status !== 'delivered' && o.status !== 'cancelled')
    .reduce((s, o) => s + extraDelivery(o), 0);
  const rangeExtraEarned = orders
    .filter(o => o.status === 'delivered')
    .reduce((s, o) => s + extraDelivery(o), 0);



  // ===== Profit calculations (based on supplier_price vs selling price) =====
  const productMap = new Map(products.map(p => [p.id, p]));
  const productByName = new Map(products.map(p => [p.name?.toLowerCase().trim(), p]));

  type ProfitAgg = { name: string; image?: string; units: number; revenue: number; cost: number; profit: number };
  const profitByProduct = new Map<string, ProfitAgg>();
  let totalCost = 0;
  let totalProfit = 0;
  let totalSoldRevenue = 0;
  let unitsSold = 0;
  let unknownCostUnits = 0;

  for (const order of orders) {
    if (order.status === 'cancelled') continue;
    const items = Array.isArray(order.items) ? (order.items as any[]) : [];
    for (const it of items) {
      const qty = Number(it.quantity) || 0;
      const price = Number(it.price) || 0;
      const lineRevenue = price * qty;
      const prod = (it.productId && productMap.get(it.productId)) ||
        (it.productName && productByName.get(String(it.productName).toLowerCase().trim()));
      const supplierPrice = prod ? Number((prod as any).supplier_price) || 0 : 0;
      const lineCost = supplierPrice * qty;
      const lineProfit = lineRevenue - lineCost;

      totalSoldRevenue += lineRevenue;
      totalCost += lineCost;
      totalProfit += lineProfit;
      unitsSold += qty;
      if (!prod || !supplierPrice) unknownCostUnits += qty;

      const key = prod?.id || it.productName || 'unknown';
      const existing = profitByProduct.get(key) || {
        name: prod?.name || it.productName || 'Unknown',
        image: prod?.image,
        units: 0, revenue: 0, cost: 0, profit: 0,
      };
      existing.units += qty;
      existing.revenue += lineRevenue;
      existing.cost += lineCost;
      existing.profit += lineProfit;
      profitByProduct.set(key, existing);
    }
  }

  const topProfitProducts = Array.from(profitByProduct.values())
    .sort((a, b) => b.profit - a.profit)
    .slice(0, 8);

  // Driver cost: per-order commission (default 1 KWD, admin can override per order). Paid out, not our profit.
  const totalDriverCost = orders
    .filter(o => o.status === 'delivered')
    .reduce((sum, o) => sum + (Number((o as any).driver_commission ?? DRIVER_COST_PER_DELIVERED_ORDER) || 0), 0);
  const netProfitAfterDriver = totalProfit - totalDriverCost;
  const profitMargin = totalSoldRevenue > 0 ? (netProfitAfterDriver / totalSoldRevenue) * 100 : 0;

  // ===== Total inventory stock & value =====
  let totalStock = 0;
  let totalInventoryValue = 0;

  // Products with variations
  for (const v of allVariations) {
    totalStock += v.stock;
    const prod = products.find(p => p.id === v.product_id);
    const unitPrice = (v.price != null ? Number(v.price) : (prod ? Number(prod.price) : 0));
    totalInventoryValue += v.stock * unitPrice;
  }

  // Products without variations
  for (const p of products) {
    if (!productsWithVariations.has(p.id)) {
      const stock = p.stock ?? 0;
      totalStock += stock;
      totalInventoryValue += stock * Number(p.price);
    }
  }

  const stats = [
    { label: 'Total Revenue', value: `${totalRevenue.toFixed(3)} KWD`, icon: DollarSign, change: `${deliveredOrders} delivered orders`, tone: 'primary' as const },
    { label: 'Net Profit', value: `${netProfitAfterDriver.toFixed(3)} KWD`, icon: TrendingUp, change: `${profitMargin.toFixed(1)}% margin`, tone: 'profit' as const },
    { label: 'Total Cost', value: `${totalCost.toFixed(3)} KWD`, icon: Wallet, change: `${unitsSold} units sold`, tone: 'cost' as const },
    { label: 'Driver Cost', value: `${totalDriverCost.toFixed(3)} KWD`, icon: Truck, change: `${deliveredOrders} delivered (commissions)`, tone: 'cost' as const },
    {
      label: 'Promotion Cost',
      value: kdCost(adSummary.totalKd),
      icon: Megaphone,
      change: lifetimeDeliveredOrders > 0
        ? `${kdCost(adSummary.perDelivered, true)} / delivered order (lifetime avg)`
        : ordersLoading ? 'Loading orders…' : 'Add in Ad Cost',
      tone: 'cost' as const,
    },
    {
      label: 'Marketing Cost / Pair',
      value: kdCost(adSummary.perPair, true),
      icon: Megaphone,
      change: ordersLoading ? 'Loading lifetime pairs…' : `${kdCost(adSummary.totalKd)} spend ÷ ${lifetimePairs} pairs (all-time)`,
      tone: 'cost' as const,
    },
    {
      label: 'Marketing Cost / Order',
      value: kdCost(adSummary.perOrder, true),
      icon: Megaphone,
      change: ordersLoading ? 'Loading lifetime orders…' : `${kdCost(adSummary.totalKd)} spend ÷ ${lifetimeOrders} orders (all-time)`,
      tone: 'cost' as const,
    },
    {
      label: 'Extra Delivery Profit',
      value: `${lifetimeExtraEarned.toFixed(3)} KWD`,
      icon: Truck,
      change: `+${lifetimeExtraPending.toFixed(3)} KWD pending • ${rangeExtraEarned.toFixed(3)} in range`,
      tone: 'profit' as const,
    },


    { label: 'Total Orders', value: orders.length, icon: ShoppingCart, change: `${pendingOrders} pending`, tone: 'primary' as const },
    { label: 'Products', value: products.length, icon: Package, change: `${products.filter(p => p.is_active).length} active`, tone: 'primary' as const },
    { label: 'Delivered', value: deliveredOrders, icon: Clock, change: `${Math.round((deliveredOrders / (orders.length || 1)) * 100)}% rate`, tone: 'primary' as const },
    { label: 'Total Stock', value: totalStock.toLocaleString(), icon: Boxes, change: `${allVariations.length} variations`, tone: 'primary' as const },
    { label: 'Inventory Value', value: `${totalInventoryValue.toFixed(3)} KWD`, icon: Tag, change: 'at current prices', tone: 'profit' as const },
  ];

  // Build revenue by status
  const statusData = [
    { name: 'Pending', value: orders.filter(o => o.status === 'pending').length },
    { name: 'Confirmed', value: orders.filter(o => o.status === 'confirmed').length },
    { name: 'Shipped', value: orders.filter(o => o.status === 'shipped').length },
    { name: 'Delivered', value: orders.filter(o => o.status === 'delivered').length },
    { name: 'Cancelled', value: orders.filter(o => o.status === 'cancelled').length },
  ].filter(d => d.value > 0);

  // Category breakdown from products
  const catMap = new Map<string, number>();
  products.forEach(p => catMap.set(p.category, (catMap.get(p.category) || 0) + 1));
  const categoryData = Array.from(catMap.entries()).map(([name, value]) => ({ name, value }));

  const COLORS = ['hsl(217, 91%, 56%)', 'hsl(210, 100%, 45%)', 'hsl(0, 80%, 56%)', 'hsl(45, 100%, 50%)', 'hsl(160, 70%, 40%)'];
  const tooltipStyle = { background: '#fff', border: '1px solid hsl(220, 13%, 89%)', borderRadius: 8, fontFamily: 'Inter', boxShadow: '0 4px 12px rgba(0,0,0,0.08)' };
  const gridStroke = 'hsl(220, 13%, 91%)';
  const axisStroke = 'hsl(220, 10%, 60%)';

  const statusColors: Record<string, string> = {
    pending: 'bg-yellow-100 text-yellow-700', confirmed: 'bg-blue-100 text-blue-700',
    shipped: 'bg-purple-100 text-purple-700', delivered: 'bg-green-100 text-green-700',
    cancelled: 'bg-red-100 text-red-700',
  };

  // Revenue per order for chart
  const revenueByOrder = orders.slice().reverse().slice(0, 10).map((o, i) => ({
    name: o.order_number || `#${i + 1}`,
    revenue: Number(o.total),
  }));

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-3xl font-bold uppercase tracking-wider text-foreground">Dashboard</h1>
          <p className="font-body text-sm text-muted-foreground mt-1">Welcome back to SRK Collection admin</p>
        </div>
        <Link
          to="/admin/product-feed"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-primary text-primary-foreground hover:opacity-90 transition font-body text-sm font-semibold"
        >
          <Megaphone className="w-4 h-4" /> Export Facebook Feed
        </Link>
      </div>

      {/* Date range filter */}
      <div className="mb-6 bg-card border border-border rounded-lg p-4 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 text-foreground">
          <Calendar className="w-4 h-4 text-primary" />
          <span className="font-heading text-xs font-bold uppercase tracking-wider">Date Range</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {([
            { k: 'today', l: 'Today' },
            { k: '7d', l: '7 Days' },
            { k: '30d', l: '30 Days' },
            { k: '90d', l: '90 Days' },
            { k: 'all', l: 'All Time' },
          ] as { k: RangePreset; l: string }[]).map(p => (
            <button
              key={p.k}
              onClick={() => applyPreset(p.k)}
              className={`px-3 py-1.5 rounded-md font-body text-xs font-medium border transition-colors ${
                preset === p.k ? 'bg-primary text-primary-foreground border-primary' : 'bg-card text-muted-foreground border-border hover:text-foreground'
              }`}
            >
              {p.l}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 ml-auto">
          <input
            type="date"
            value={fromDate}
            onChange={e => { setFromDate(e.target.value); setPreset('custom'); }}
            className="px-2 py-1.5 rounded-md border border-border bg-background font-body text-xs text-foreground"
          />
          <span className="text-muted-foreground text-xs">to</span>
          <input
            type="date"
            value={toDate}
            onChange={e => { setToDate(e.target.value); setPreset('custom'); }}
            className="px-2 py-1.5 rounded-md border border-border bg-background font-body text-xs text-foreground"
          />
        </div>
        <div className="w-full text-xs text-muted-foreground font-body">
          Showing <strong className="text-foreground">{orders.length}</strong> orders · {deliveredOrders} delivered · {pendingOrders} pending · {confirmedOrders} confirmed · {shippedOrders} shipped · {cancelledOrders} cancelled
        </div>
      </div>


      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 mb-8">
        {stats.map(stat => {
          const iconColor = stat.tone === 'profit'
            ? 'text-emerald-600'
            : stat.tone === 'cost'
              ? 'text-orange-600'
              : 'text-primary';
          const valueColor = stat.tone === 'profit'
            ? 'text-emerald-600'
            : stat.tone === 'cost'
              ? 'text-orange-600'
              : 'text-foreground';
          return (
            <div key={stat.label} className="bg-card border border-border p-5 rounded-lg hover:border-primary/30 transition-colors">
              <div className="flex items-center justify-between mb-3">
                <stat.icon className={`w-5 h-5 ${iconColor}`} />
                <span className="font-body text-[11px] text-muted-foreground font-semibold">{stat.change}</span>
              </div>
              <p className={`font-heading text-xl font-bold ${valueColor}`}>{stat.value}</p>
              <p className="font-body text-xs text-muted-foreground mt-1">{stat.label}</p>
            </div>
          );
        })}
      </div>

      {unknownCostUnits > 0 && (
        <div className="mb-6 bg-yellow-50 border border-yellow-200 rounded-lg p-3 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-yellow-700 shrink-0" />
          <p className="font-body text-xs text-yellow-800">
            <strong>{unknownCostUnits}</strong> sold unit(s) have no supplier price set — profit may be inaccurate. Add supplier price in Products to fix.
          </p>
        </div>
      )}

      {lowStockItems.length > 0 && (
        <div className="mb-8 bg-card border-2 border-destructive/40 rounded-lg overflow-hidden">
          <div className="flex items-center justify-between gap-3 p-4 bg-destructive/10 border-b border-destructive/20">
            <div className="flex items-center gap-3">
              <AlertTriangle className="w-5 h-5 text-destructive" />
              <div>
                <h3 className="font-heading text-base font-bold uppercase tracking-wider text-destructive">Low Stock Alert</h3>
                <p className="font-body text-xs text-muted-foreground">
                  {lowStockItems.length} item{lowStockItems.length > 1 ? 's' : ''} at or below {LOW_STOCK_THRESHOLD} units
                </p>
              </div>
            </div>
            <Link to="/admin/products" className="font-body text-xs font-bold uppercase tracking-wider text-primary hover:text-primary/80">
              Manage →
            </Link>
          </div>
          <div className="divide-y divide-border max-h-72 overflow-y-auto">
            {lowStockItems.slice(0, 20).map(item => (
              <Link
                key={item.key}
                to={`/admin/products?view=${item.productId}`}
                className="flex items-center gap-3 p-3 hover:bg-secondary/50 transition-colors"
              >
                {item.image && (
                  <img src={item.image} alt={item.name} className="w-10 h-10 object-cover rounded bg-secondary flex-shrink-0" />
                )}
                <div className="flex-1 min-w-0">
                  <p className="font-body text-sm font-semibold text-foreground truncate">{item.name}</p>
                  <p className="font-body text-xs text-muted-foreground">{item.label}</p>
                </div>
                <span className={`px-2.5 py-1 text-xs font-body font-bold rounded-full ${item.stock === 0 ? 'bg-destructive text-destructive-foreground' : 'bg-destructive/10 text-destructive'}`}>
                  {item.stock} left
                </span>
              </Link>
            ))}
            {lowStockItems.length > 20 && (
              <p className="p-3 text-center font-body text-xs text-muted-foreground">+{lowStockItems.length - 20} more</p>
            )}
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-4 mb-8">
        <div className="lg:col-span-2 bg-card border border-border p-6 rounded-lg">
          <h3 className="font-heading text-lg font-bold uppercase tracking-wider mb-4 text-foreground">Revenue by Order</h3>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={revenueByOrder}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
              <XAxis dataKey="name" stroke={axisStroke} fontSize={12} />
              <YAxis stroke={axisStroke} fontSize={12} />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="revenue" fill="hsl(217, 91%, 56%)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-card border border-border p-6 rounded-lg">
          <h3 className="font-heading text-lg font-bold uppercase tracking-wider mb-4 text-foreground">Products by Category</h3>
          <ResponsiveContainer width="100%" height={280}>
            <PieChart>
              <Pie data={categoryData} cx="50%" cy="50%" outerRadius={90} dataKey="value" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false}>
                {categoryData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
              </Pie>
              <Tooltip contentStyle={tooltipStyle} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="bg-card border border-border p-6 rounded-lg">
          <h3 className="font-heading text-lg font-bold uppercase tracking-wider mb-4 text-foreground">Order Status</h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={statusData}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
              <XAxis dataKey="name" stroke={axisStroke} fontSize={12} />
              <YAxis stroke={axisStroke} fontSize={12} />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="value" fill="hsl(217, 91%, 56%)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-card border border-border p-6 rounded-lg">
          <h3 className="font-heading text-lg font-bold uppercase tracking-wider mb-4 text-foreground">Recent Orders</h3>
          <div className="space-y-3">
            {orders.slice(0, 5).map(order => (
              <div key={order.id} className="flex items-center justify-between py-2 border-b border-border last:border-0">
                <div>
                  <p className="font-body text-sm font-semibold text-foreground">{order.order_number}</p>
                  <p className="font-body text-xs text-muted-foreground">{order.customer_name}</p>
                </div>
                <div className="text-right">
                  <p className="font-body text-sm font-bold text-primary">{Number(order.total)} KWD</p>
                  <span className={`inline-block px-2 py-0.5 text-xs font-body font-semibold rounded-full uppercase ${statusColors[order.status] || ''}`}>{order.status}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Profit by Product */}
      <div className="mt-4 bg-card border border-border p-6 rounded-lg">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-heading text-lg font-bold uppercase tracking-wider text-foreground flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-emerald-600" /> Most Profitable Products
          </h3>
          <span className="font-body text-xs text-muted-foreground">Excluding cancelled orders</span>
        </div>
        {topProfitProducts.length === 0 ? (
          <p className="font-body text-sm text-muted-foreground py-4 text-center">No sales data yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="font-body text-xs uppercase tracking-wider text-muted-foreground py-2">Product</th>
                  <th className="font-body text-xs uppercase tracking-wider text-muted-foreground py-2 text-right">Units</th>
                  <th className="font-body text-xs uppercase tracking-wider text-muted-foreground py-2 text-right hidden sm:table-cell">Revenue</th>
                  <th className="font-body text-xs uppercase tracking-wider text-muted-foreground py-2 text-right hidden sm:table-cell">Cost</th>
                  <th className="font-body text-xs uppercase tracking-wider text-muted-foreground py-2 text-right">Profit</th>
                  <th className="font-body text-xs uppercase tracking-wider text-muted-foreground py-2 text-right">Margin</th>
                </tr>
              </thead>
              <tbody>
                {topProfitProducts.map((p, i) => {
                  const margin = p.revenue > 0 ? (p.profit / p.revenue) * 100 : 0;
                  return (
                    <tr key={i} className="border-b border-border last:border-0">
                      <td className="py-3">
                        <div className="flex items-center gap-3">
                          {p.image && <img src={p.image} alt={p.name} className="w-10 h-10 object-cover rounded bg-secondary shrink-0" />}
                          <span className="font-body text-sm font-semibold text-foreground truncate max-w-[200px]">{p.name}</span>
                        </div>
                      </td>
                      <td className="py-3 text-right font-body text-sm text-foreground">{p.units}</td>
                      <td className="py-3 text-right font-body text-sm text-foreground hidden sm:table-cell">{p.revenue.toFixed(3)}</td>
                      <td className="py-3 text-right font-body text-sm text-muted-foreground hidden sm:table-cell">{p.cost.toFixed(3)}</td>
                      <td className={`py-3 text-right font-body text-sm font-bold ${p.profit >= 0 ? 'text-emerald-600' : 'text-destructive'}`}>{p.profit.toFixed(3)}</td>
                      <td className={`py-3 text-right font-body text-xs font-semibold ${margin >= 0 ? 'text-emerald-600' : 'text-destructive'}`}>{margin.toFixed(1)}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default Dashboard;

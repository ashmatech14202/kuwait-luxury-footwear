import { Link, Outlet, useLocation } from 'react-router-dom';
import { LayoutDashboard, Package, ShoppingCart, Tag, Image, Settings, Users, BarChart3, ChevronLeft, Menu, Megaphone, LogOut, FolderTree, UserSearch, Activity, Truck, MessageSquare, FileText, X, TrendingUp, Sparkles, UserCog, History, Send, Upload, Database, Rss, Eye, Wallet, MessagesSquare, Bell, DollarSign, Briefcase, CreditCard, PackagePlus, Shapes, Lock, Ruler, ChevronDown, LineChart, Boxes, Lightbulb, Undo2, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { useIsMobile } from '@/hooks/use-mobile';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import WhatsAppNotifier from '@/components/admin/WhatsAppNotifier';

type NavItem = { path: string; label: string; icon: any; exact?: boolean; permission?: string; children?: NavItem[] };

const biItems: NavItem[] = [
  { path: '/admin/bi', label: 'Analytics Overview', icon: LineChart, exact: true, permission: 'business_intelligence' },
  { path: '/admin/bi/products', label: 'Product Performance', icon: Package, permission: 'business_intelligence' },
  { path: '/admin/bi/customers', label: 'Customer Intelligence', icon: Users, permission: 'business_intelligence' },
  { path: '/admin/bi/returns', label: 'Return & Cancellation Analysis', icon: Undo2, permission: 'business_intelligence' },
  { path: '/admin/bi/recommendations', label: 'Product Recommendations', icon: Lightbulb, permission: 'business_intelligence' },
  { path: '/admin/bi/inventory', label: 'Demand & Inventory', icon: Boxes, permission: 'business_intelligence' },
  { path: '/admin/bi/settings', label: 'BI Settings', icon: SlidersHorizontal, permission: 'business_intelligence' },
];

const navItems: NavItem[] = [
  { path: '/admin', label: 'Dashboard', icon: LayoutDashboard, exact: true, permission: 'dashboard' },
  { path: '/admin/products', label: 'Products', icon: Package, permission: 'products' },
  { path: '/admin/size-check', label: 'Size Check', icon: Ruler, permission: 'products' },
  { path: '/admin/categories', label: 'Categories', icon: FolderTree, permission: 'categories' },
  { path: '/admin/item-types', label: 'Item Types', icon: Shapes, permission: 'product_types' },
  { path: '/admin/orders', label: 'Orders', icon: ShoppingCart, permission: 'orders' },
  { path: '/admin/coupons', label: 'Coupons', icon: Tag, permission: 'coupons' },
  { path: '/admin/checkout-leads', label: 'Checkout Leads', icon: UserSearch, permission: 'leads' },
  { path: '/admin/banners', label: 'Banners', icon: Image, permission: 'banners' },
  { path: '/admin/reviews', label: 'Reviews', icon: MessageSquare, permission: 'reviews' },
  { path: '/admin/reply-maker', label: 'AI Reply Maker', icon: Sparkles, permission: 'reply_maker' },
  { path: '/admin/analytics', label: 'Analytics', icon: BarChart3, permission: 'analytics' },
  { path: '/admin/best-sellers', label: 'Best Sellers', icon: TrendingUp, permission: 'best_sellers' },
  { path: '/admin/bi', label: 'Business Intelligence', icon: BarChart3, permission: 'business_intelligence', children: biItems },
  { path: '/admin/visitor-analytics', label: 'Visitor Tracker', icon: Activity, permission: 'visitor_analytics' },
  { path: '/admin/product-views', label: 'Product Views', icon: Eye, permission: 'visitor_analytics' },
  { path: '/admin/customers', label: 'Customers', icon: Users, permission: 'customers' },
  { path: '/admin/imported-customers', label: 'Imported Customers', icon: Upload, permission: 'imported_customers' },
  { path: '/admin/customer-lookup', label: 'Customer Lookup', icon: UserSearch, permission: 'customer_lookup' },
  { path: '/admin/marketing', label: 'Marketing', icon: Megaphone, permission: 'marketing' },
  { path: '/admin/product-feed', label: 'Product Feed', icon: Rss, permission: 'marketing' },
  { path: '/admin/bulk-whatsapp', label: 'Bulk WhatsApp', icon: Send, permission: 'bulk_whatsapp' },
  { path: '/admin/whatsapp-chat', label: 'WhatsApp Chat', icon: MessagesSquare, permission: 'bulk_whatsapp' },
  { path: '/admin/whatsapp-templates', label: 'WhatsApp Templates', icon: FileText, permission: 'bulk_whatsapp' },
  { path: '/admin/whatsapp-leads', label: 'WhatsApp Leads', icon: UserSearch, permission: 'bulk_whatsapp' },
  { path: '/admin/push-notifications', label: 'Push Notifications', icon: Bell, permission: 'bulk_whatsapp' },
  { path: '/admin/whatsapp-marketing-report', label: 'WA Marketing Report', icon: DollarSign, permission: 'bulk_whatsapp' },
  { path: '/admin/shipping', label: 'Shipping Methods', icon: Truck, permission: 'shipping' },
  { path: '/admin/payments', label: 'Payment Methods', icon: CreditCard, permission: 'payments' },
  { path: '/admin/pages', label: 'Pages', icon: FileText, permission: 'pages' },
  { path: '/admin/team', label: 'Team & Drivers', icon: UserCog, permission: 'team' },
  { path: '/admin/employees', label: 'Employees & Salary', icon: Wallet, permission: 'employees' },
  { path: '/admin/suppliers', label: 'Suppliers', icon: Briefcase, permission: 'settings' },
  { path: '/admin/supplier-order-ai', label: 'AI Supplier Order', icon: PackagePlus, permission: 'products' },
  { path: '/admin/ads', label: 'Ads', icon: Megaphone, permission: 'ads' },
  { path: '/admin/marketing-cost', label: 'Ad Cost', icon: DollarSign, permission: 'analytics' },
  { path: '/admin/activity-logs', label: 'Activity Logs', icon: History, permission: 'activity_logs' },
  { path: '/admin/database-export', label: 'Database Export', icon: Database, permission: 'settings' },
  { path: '/admin/site-lock', label: 'Site Lock', icon: Lock, permission: 'site_lock' },
  { path: '/admin/settings', label: 'Settings', icon: Settings, permission: 'settings' },
];

const AdminLayout = () => {
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const { user, signOut, isDriver, isAdmin, isStaff, permissions } = useAdminAuth();
  const isMobile = useIsMobile();
  const visibleNav = isAdmin
    ? navItems
    : isDriver && !isStaff
      ? navItems.filter(i => i.path === '/admin/orders')
      : isStaff
        ? navItems.filter(i => !i.permission || permissions.includes(i.permission))
        : navItems;

  const isActive = (path: string, exact?: boolean) => {
    if (exact) return location.pathname === path;
    return location.pathname.startsWith(path);
  };

  const handleLogout = async () => {
    await signOut();
    window.location.href = '/admin/login';
  };

  const sidebarContent = (
    <>
      <nav className="flex-1 py-4 space-y-1 px-2 overflow-y-auto">
        {visibleNav.map(item => {
          const active = isActive(item.path, item.exact);
          const showLabel = isMobile || !collapsed;
          const linkClass = (on: boolean) => `flex items-center gap-3 px-3 py-2.5 rounded-md font-body text-sm transition-all ${
            on
              ? 'bg-sidebar-primary/15 text-sidebar-primary border-l-2 border-sidebar-primary'
              : 'text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent'
          }`;
          if (item.children) {
            const expanded = openGroup === item.path || (openGroup === null && active);
            return (
              <div key={item.path}>
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => { setOpenGroup(expanded ? '' : item.path); if (!showLabel) setCollapsed(false); }}
                  className={`${linkClass(active && !expanded)} w-full text-left`}
                  title={!showLabel ? item.label : undefined}
                >
                  <item.icon className="w-5 h-5 shrink-0" />
                  {showLabel && <span className="font-medium flex-1">{item.label}</span>}
                  {showLabel && <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`} />}
                </button>
                {expanded && showLabel && (
                  <div className="mt-1 ml-4 pl-2 border-l border-sidebar-border space-y-1">
                    {item.children.map(child => (
                      <Link
                        key={child.path}
                        to={child.path}
                        onClick={() => isMobile && setMobileOpen(false)}
                        className={linkClass(isActive(child.path, child.exact))}
                      >
                        <child.icon className="w-4 h-4 shrink-0" />
                        <span className="font-medium text-[13px]">{child.label}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          }
          return (
            <Link
              key={item.path}
              to={item.path}
              onClick={() => isMobile && setMobileOpen(false)}
              className={linkClass(active)}
              title={!showLabel ? item.label : undefined}
            >
              <item.icon className="w-5 h-5 shrink-0" />
              {showLabel && <span className="font-medium">{item.label}</span>}
            </Link>
          );
        })}
      </nav>

      <div className="p-3 border-t border-sidebar-border space-y-1">
        {(isMobile || !collapsed) && user && (
          <div className="px-3 py-2">
            <p className="font-body text-xs text-sidebar-foreground/40 truncate">{user.email}</p>
          </div>
        )}
        <button
          onClick={handleLogout}
          className="flex items-center gap-3 px-3 py-2.5 rounded-md font-body text-sm text-sidebar-foreground/60 hover:text-destructive transition-colors w-full"
          title={!isMobile && collapsed ? 'Logout' : undefined}
        >
          <LogOut className="w-5 h-5 shrink-0" />
          {(isMobile || !collapsed) && <span>Logout</span>}
        </button>
        <Link
          to="/"
          className="flex items-center gap-3 px-3 py-2.5 rounded-md font-body text-sm text-sidebar-foreground/60 hover:text-sidebar-primary transition-colors"
        >
          <ChevronLeft className="w-5 h-5 shrink-0" />
          {(isMobile || !collapsed) && <span>Back to Store</span>}
        </Link>
      </div>
    </>
  );

  if (isMobile) {
    return (
      <div className="min-h-screen bg-secondary/30">
        {/* Mobile top bar */}
        <div className="sticky top-0 z-30 bg-sidebar border-b border-sidebar-border h-14 flex items-center justify-between px-4">
          <button onClick={() => setMobileOpen(true)} className="text-sidebar-foreground/60 hover:text-sidebar-foreground">
            <Menu className="w-6 h-6" />
          </button>
          <Link to="/admin" className="flex items-center gap-2">
            <img src="/logo.png" alt="SRK Collection" className="h-8 w-auto brightness-0 invert" />
            <span className="text-xs text-sidebar-foreground/60 font-body">Admin</span>
          </Link>
          <div className="w-6" />
        </div>

        {/* Mobile sheet sidebar */}
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent side="left" className="w-72 p-0 bg-sidebar border-sidebar-border flex flex-col">
            <SheetTitle className="sr-only">Admin Navigation</SheetTitle>
            <div className="h-14 flex items-center justify-between px-4 border-b border-sidebar-border">
              <Link to="/admin" className="flex items-center gap-2" onClick={() => setMobileOpen(false)}>
                <img src="/logo.png" alt="SRK Collection" className="h-8 w-auto brightness-0 invert" />
                <span className="text-xs text-sidebar-foreground/60 font-body">Admin</span>
              </Link>
            </div>
            {sidebarContent}
          </SheetContent>
        </Sheet>

        <main className="p-4">
          <Outlet />
        </main>
        <WhatsAppNotifier />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-secondary/30 flex">
      <aside className={`${collapsed ? 'w-16' : 'w-64'} bg-sidebar border-r border-sidebar-border flex flex-col shrink-0 transition-all duration-300 fixed h-full z-40`}>
        <div className="h-16 flex items-center justify-between px-4 border-b border-sidebar-border">
          {!collapsed && (
            <Link to="/admin" className="flex items-center gap-2">
              <img src="/logo.png" alt="SRK Collection" className="h-10 w-auto brightness-0 invert" />
              <span className="text-xs text-sidebar-foreground/60 font-body font-normal">Admin</span>
            </Link>
          )}
          <button onClick={() => setCollapsed(!collapsed)} className="text-sidebar-foreground/60 hover:text-sidebar-foreground transition-colors">
            {collapsed ? <Menu className="w-5 h-5" /> : <ChevronLeft className="w-5 h-5" />}
          </button>
        </div>
        {sidebarContent}
      </aside>

      <main className={`flex-1 ${collapsed ? 'ml-16' : 'ml-64'} transition-all duration-300`}>
        <div className="p-6 lg:p-8">
          <Outlet />
        </div>
      </main>
      <WhatsAppNotifier />
    </div>
  );
};

export default AdminLayout;

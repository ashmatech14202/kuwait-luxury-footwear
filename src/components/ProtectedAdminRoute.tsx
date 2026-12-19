import { Navigate, useLocation } from 'react-router-dom';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { Loader2 } from 'lucide-react';

interface Props {
  children: React.ReactNode;
  permission?: string;
}

const ProtectedAdminRoute: React.FC<Props> = ({ children, permission }) => {
  const { user, isAdmin, isDriver, isStaff, permissions, loading } = useAdminAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin text-primary mx-auto mb-3" />
          <p className="font-body text-sm text-muted-foreground">Verifying access...</p>
        </div>
      </div>
    );
  }

  if (!user) return <Navigate to="/admin/login" replace />;

  // Driver: only allowed on /admin/orders and order detail pages
  if (isDriver && !isAdmin && !isStaff) {
    const allowed = location.pathname.startsWith('/admin/orders');
    if (!allowed) return <Navigate to="/admin/orders" replace />;
    return <>{children}</>;
  }

  // Admin → full access
  if (isAdmin) return <>{children}</>;

  // Staff → must have the section permission
  if (isStaff) {
    if (!permission) return <>{children}</>;
    if (permissions.includes(permission)) return <>{children}</>;
    // Redirect to first allowed section (fallback to login if none)
    const sectionPath: Record<string, string> = {
      dashboard: '/admin',
      products: '/admin/products',
      categories: '/admin/categories',
      product_types: '/admin/item-types',
      orders: '/admin/orders',
      coupons: '/admin/coupons',
      leads: '/admin/checkout-leads',
      banners: '/admin/banners',
      reviews: '/admin/reviews',
      reply_maker: '/admin/reply-maker',
      analytics: '/admin/analytics',
      best_sellers: '/admin/best-sellers',
      business_intelligence: '/admin/bi',
      visitor_analytics: '/admin/visitor-analytics',
      customers: '/admin/customers',
      imported_customers: '/admin/imported-customers',
      customer_lookup: '/admin/customer-lookup',
      marketing: '/admin/marketing',
      ads: '/admin/ads',
      bulk_whatsapp: '/admin/bulk-whatsapp',
      shipping: '/admin/shipping',
      pages: '/admin/pages',
      team: '/admin/team',
      activity_logs: '/admin/activity-logs',
      settings: '/admin/settings',
    };
    const first = permissions.map(p => sectionPath[p]).find(Boolean);
    if (first && location.pathname !== first) return <Navigate to={first} replace />;
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="text-center max-w-md">
          <h1 className="font-heading text-2xl font-bold uppercase tracking-wider text-foreground mb-3">No Access</h1>
          <p className="font-body text-sm text-muted-foreground">No sections have been assigned to your account yet. Please contact an admin.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="text-center max-w-md">
        <h1 className="font-heading text-3xl font-bold uppercase tracking-wider text-foreground mb-4">Access Denied</h1>
        <p className="font-body text-sm text-muted-foreground mb-6">
          Your account does not have admin privileges. Contact the store owner for access.
        </p>
        <button onClick={() => window.location.href = '/'}
          className="bg-primary text-primary-foreground px-6 py-3 rounded-md font-body text-sm font-bold tracking-wider uppercase hover:bg-primary/90 transition-all">
          Go to Store
        </button>
      </div>
    </div>
  );
};

export default ProtectedAdminRoute;

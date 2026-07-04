// Section keys used to gate access for staff users.
export const PERMISSION_SECTIONS: { key: string; label: string }[] = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'products', label: 'Products' },
  { key: 'categories', label: 'Categories' },
  { key: 'orders', label: 'Orders' },
  { key: 'leads', label: 'Checkout Leads' },
  { key: 'banners', label: 'Banners' },
  { key: 'coupons', label: 'Coupons' },
  { key: 'reviews', label: 'Reviews' },
  { key: 'reply_maker', label: 'AI Reply Maker' },
  { key: 'analytics', label: 'Analytics' },
  { key: 'best_sellers', label: 'Best Sellers' },
  { key: 'visitor_analytics', label: 'Visitor Tracker' },
  { key: 'customers', label: 'Customers' },
  { key: 'imported_customers', label: 'Imported Customers' },
  { key: 'customer_lookup', label: 'Customer Lookup' },
  { key: 'marketing', label: 'Marketing' },
  { key: 'bulk_whatsapp', label: 'Bulk WhatsApp' },
  { key: 'shipping', label: 'Shipping Methods' },
  { key: 'payments', label: 'Payment Methods' },
  { key: 'pages', label: 'Pages' },
  { key: 'team', label: 'Team & Drivers' },
  { key: 'employees', label: 'Employees & Salary' },
  { key: 'activity_logs', label: 'Activity Logs' },
  { key: 'settings', label: 'Settings' },
];

export const ALL_PERMISSION_KEYS = PERMISSION_SECTIONS.map(s => s.key);

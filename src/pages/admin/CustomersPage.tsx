import { useEffect, useMemo, useState } from 'react';
import { useOrders, useSettings } from '@/hooks/useDatabase';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Mail, Phone, MapPin, Plus, MessageCircle, Pencil, Trash2, Send, UserPlus, Search, X } from 'lucide-react';
import { toast } from 'sonner';
import { logActivity } from '@/lib/activity-log';

const sanitizePhone = (p: string) => (p || '').replace(/[^\d]/g, '');

type ManualCustomer = {
  id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  tag: string;
  created_at: string;
};

const templates: Record<string, string> = {
  elite: `Hello {name}! 👑✨\n\nYou are one of our Elite Customers at {site} — thank you for trusting us! ❤️\n\n🎁 NEW ARRIVALS just dropped — Nike, Adidas, Puma & more\n🔥 LIMITED-TIME DEALS only for our loyal customers\n🚚 FREE Delivery across Kuwait\n💵 Cash on Delivery available\n\n👉 Visit now: https://srkcollection.shop/shop\n\n— {site} Team 🇰🇼`,
  sale: `Hi {name}! 🔥\n\nFLASH SALE at {site}! 🎉\n\nUp to 50% OFF on top sports shoes — Nike, Adidas, Puma & more.\n\n🚚 Free delivery across Kuwait\n💵 Cash on Delivery\n⏰ Limited time only!\n\nShop now: https://srkcollection.shop/shop\n\n— {site}`,
  new_arrival: `Hi {name}! 👟✨\n\nFresh new arrivals just landed at {site}!\n\nCheck out the latest Nike, Adidas & Puma collection — exclusive styles, limited stock.\n\n👉 https://srkcollection.shop/shop\n\nFree delivery + COD available 🇰🇼\n\n— {site}`,
  first_order: `Hi {name}! 🎉\n\nWelcome to the {site} family! ❤️\n\nThank you for your *first order* with us. We are preparing it with extra care and it will be on its way to you very soon. 🚚\n\nAs a warm welcome, here is a special gift for your *next order*:\n🎁 Use code *WELCOME20* for 20% OFF\n\n👉 Browse more: https://srkcollection.shop/shop\n\n— {site} Team 🇰🇼`,
  follow_up: `Hi {name}! 👋\n\nThis is {site} — just checking in! 😊\n\nWe have some amazing new arrivals and exclusive offers waiting for you.\n\n🚚 FREE Delivery across Kuwait\n💵 Cash on Delivery available\n\n👉 https://srkcollection.shop/shop\n\nReply here if you need any help picking the right pair!\n\n— {site} Team 🇰🇼`,
  tiktok_old: `Hello {name}! 👋\n\nYou already bought shoes from us on TikTok — thank you for that trust! 🙏\n\nWe have exciting news: {site} is now LIVE on our own website! 🎉\n\n🛒 All top brands in one place — Nike, Adidas, Puma, Jordan & more\n⭐ Better quality, 100% authentic products\n🔥 New collections dropping every week\n🚚 FREE Delivery across Kuwait\n💵 Cash on Delivery available\n\nNo more scrolling TikTok — browse everything easily on our site:\n👉 https://srkcollection.shop/shop\n\nWe saved something special for our TikTok family. ❤️\n\n— {site} Team 🇰🇼`,
  custom: '',
};

const templateLabels: Record<string, string> = {
  elite: '👑 Elite Customer',
  sale: '🔥 Flash Sale',
  new_arrival: '✨ New Arrivals',
  first_order: '🎉 Welcome',
  follow_up: '💬 Follow Up',
  tiktok_old: '📱 TikTok → Website',
  custom: '✍️ Custom',
};

const emptyForm = { name: '', phone: '', email: '', address: '', notes: '', tag: '' };

type ImportedCustomer = {
  id: string;
  name: string;
  phone: string;
  tag: string;
  notes: string;
  source: string;
  created_at: string;
};

const IMPORTED_PAGE_SIZE = 50;

const CustomersPage = () => {
  const { data: orders = [], isLoading } = useOrders();
  const { data: settings } = useSettings();
  const siteName = settings?.site_name || 'SRK Collection';

  const [manual, setManual] = useState<ManualCustomer[]>([]);
  const [loadingManual, setLoadingManual] = useState(true);

  const [manualSearch, setManualSearch] = useState('');
  const [manualTagFilter, setManualTagFilter] = useState('');

  const [orderSearch, setOrderSearch] = useState('');

  // Imported customers (bulk vCard import)
  const [imported, setImported] = useState<ImportedCustomer[]>([]);
  const [importedCount, setImportedCount] = useState(0);
  const [importedSearch, setImportedSearch] = useState('');
  const [importedPage, setImportedPage] = useState(0);
  const [loadingImported, setLoadingImported] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ManualCustomer | null>(null);
  const [form, setForm] = useState(emptyForm);

  const [waOpen, setWaOpen] = useState(false);
  const [waTarget, setWaTarget] = useState<{ name: string; phone: string } | null>(null);
  const [templateKey, setTemplateKey] = useState('elite');
  const [message, setMessage] = useState(templates.elite);

  const loadManual = async () => {
    setLoadingManual(true);
    const { data, error } = await supabase.from('customer_profiles').select('*').order('created_at', { ascending: false });
    if (error) toast.error(error.message);
    else setManual((data || []) as ManualCustomer[]);
    setLoadingManual(false);
  };
  useEffect(() => { loadManual(); }, []);

  const loadImported = async () => {
    setLoadingImported(true);
    const from = importedPage * IMPORTED_PAGE_SIZE;
    const to = from + IMPORTED_PAGE_SIZE - 1;
    let query = (supabase as any)
      .from('imported_customers')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, to);
    const s = importedSearch.trim();
    if (s) query = query.or(`name.ilike.%${s}%,phone.ilike.%${s}%`);
    const { data, error, count } = await query;
    if (error) toast.error(error.message);
    else {
      setImported((data || []) as ImportedCustomer[]);
      setImportedCount(count || 0);
    }
    setLoadingImported(false);
  };
  useEffect(() => { loadImported(); /* eslint-disable-next-line */ }, [importedPage]);
  useEffect(() => {
    const t = setTimeout(() => { setImportedPage(0); loadImported(); }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line
  }, [importedSearch]);

  const deleteImported = async (c: ImportedCustomer) => {
    if (!window.confirm(`Delete ${c.name || c.phone}?`)) return;
    const { error } = await (supabase as any).from('imported_customers').delete().eq('id', c.id);
    if (error) return toast.error(error.message);
    toast.success('Deleted');
    loadImported();
  };

  // Aggregate from orders
  const ordersAgg = useMemo(() => {
    const map = new Map<string, { name: string; email: string; phone: string; address: string; orders: number; totalSpent: number; lastOrder: string }>();
    orders.forEach(o => {
      const key = o.customer_email || o.customer_phone;
      const existing = map.get(key);
      if (existing) {
        existing.orders += 1;
        existing.totalSpent += Number(o.total);
        if (o.created_at > existing.lastOrder) existing.lastOrder = o.created_at;
      } else {
        map.set(key, {
          name: o.customer_name, email: o.customer_email || '', phone: o.customer_phone,
          address: o.shipping_address, orders: 1, totalSpent: Number(o.total), lastOrder: o.created_at,
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => b.totalSpent - a.totalSpent);
  }, [orders]);

  // Filter helpers
  const q = (s: string) => s.toLowerCase().trim();
  const matchesSearch = (c: ManualCustomer, search: string) => {
    if (!search.trim()) return true;
    const s = q(search);
    return q(c.name).includes(s) || q(c.phone).includes(s) || q(c.email).includes(s) || q(c.notes).includes(s) || q(c.tag).includes(s);
  };

  const filteredManual = useMemo(() => {
    return manual.filter(c => {
      const searchOk = matchesSearch(c, manualSearch);
      const tagOk = !manualTagFilter || q(c.tag) === q(manualTagFilter);
      return searchOk && tagOk;
    });
  }, [manual, manualSearch, manualTagFilter]);

  const filteredOrdersAgg = useMemo(() => {
    if (!orderSearch.trim()) return ordersAgg;
    const s = q(orderSearch);
    return ordersAgg.filter(c =>
      q(c.name).includes(s) || q(c.phone).includes(s) || q(c.email).includes(s) || q(c.address).includes(s)
    );
  }, [ordersAgg, orderSearch]);

  const allTags = useMemo(() => {
    const tags = new Set<string>();
    manual.forEach(c => { if (c.tag?.trim()) tags.add(c.tag.trim()); });
    return Array.from(tags).sort();
  }, [manual]);

  const openCreate = () => { setEditing(null); setForm(emptyForm); setFormOpen(true); };
  const openEdit = (c: ManualCustomer) => {
    setEditing(c);
    setForm({ name: c.name, phone: c.phone, email: c.email || '', address: c.address || '', notes: c.notes || '', tag: c.tag || '' });
    setFormOpen(true);
  };

  const saveCustomer = async () => {
    if (!form.name.trim()) return toast.error('Name is required');
    const phone = sanitizePhone(form.phone);
    if (!phone) return toast.error('Valid phone required');
    const payload = { ...form, phone };
    if (editing) {
      const { error } = await supabase.from('customer_profiles').update(payload).eq('id', editing.id);
      if (error) return toast.error(error.message);
      toast.success('Customer updated');
      logActivity({ action: 'customer.update', entity_type: 'customer', entity_id: editing.id, description: `Updated customer ${form.name}` });
    } else {
      const { error } = await supabase.from('customer_profiles').insert(payload);
      if (error) return toast.error(error.message);
      toast.success('Customer added');
      logActivity({ action: 'customer.create', entity_type: 'customer', description: `Added customer ${form.name} (${phone})` });
    }
    setFormOpen(false);
    loadManual();
  };

  const deleteCustomer = async (c: ManualCustomer) => {
    if (!window.confirm(`Delete ${c.name}?`)) return;
    const { error } = await supabase.from('customer_profiles').delete().eq('id', c.id);
    if (error) return toast.error(error.message);
    toast.success('Deleted');
    loadManual();
  };

  const openWhatsApp = (name: string, phone: string) => {
    const cleaned = sanitizePhone(phone);
    if (!cleaned) return toast.error('Invalid phone');
    setWaTarget({ name: name || 'Customer', phone: cleaned });
    setTemplateKey('elite');
    setMessage(templates.elite);
    setWaOpen(true);
  };

  const handleTemplateChange = (key: string) => {
    setTemplateKey(key);
    setMessage(templates[key] ?? '');
  };

  const sendWhatsApp = () => {
    if (!waTarget) return;
    const rendered = message
      .replace(/\{name\}/g, waTarget.name)
      .replace(/\{site\}/g, siteName);
    if (!rendered.trim()) return toast.error('Message is empty');
    const url = `https://wa.me/${waTarget.phone}?text=${encodeURIComponent(rendered)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    logActivity({
      action: 'whatsapp.customer_send',
      entity_type: 'customer',
      entity_id: waTarget.phone,
      description: `WhatsApp sent to ${waTarget.name} (${waTarget.phone}) — ${templateLabels[templateKey]}`,
    });
    setWaOpen(false);
  };

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-3xl font-bold uppercase tracking-wider text-foreground">Customers</h1>
          <p className="font-body text-sm text-muted-foreground mt-1">
            {manual.length} saved profile{manual.length === 1 ? '' : 's'} · {ordersAgg.length} from orders
          </p>
        </div>
        <Button onClick={openCreate} className="gap-2">
          <UserPlus className="w-4 h-4" /> Add Customer
        </Button>
      </div>

      {/* Saved Customer Profiles */}
      <section className="mb-10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
          <h2 className="font-heading text-lg font-bold uppercase tracking-wider text-foreground">Saved Profiles</h2>
          <div className="flex items-center gap-2 flex-wrap">
            {allTags.length > 0 && (
              <div className="flex items-center gap-1 flex-wrap">
                <button
                  onClick={() => setManualTagFilter('')}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${!manualTagFilter ? 'bg-primary text-primary-foreground border-primary' : 'bg-card text-muted-foreground border-border hover:border-primary/30'}`}
                >
                  All
                </button>
                {allTags.map(tag => (
                  <button
                    key={tag}
                    onClick={() => setManualTagFilter(tag)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${manualTagFilter === tag ? 'bg-primary text-primary-foreground border-primary' : 'bg-card text-muted-foreground border-border hover:border-primary/30'}`}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            )}
            <div className="relative">
              <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={manualSearch}
                onChange={e => setManualSearch(e.target.value)}
                placeholder="Search name, phone, email, notes…"
                className="pl-9 h-9 w-56"
              />
              {manualSearch && (
                <button onClick={() => setManualSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
        {loadingManual ? (
          <p className="text-center py-6 text-muted-foreground text-sm">Loading…</p>
        ) : filteredManual.length === 0 ? (
          <div className="text-center py-12 bg-card border border-border rounded-lg">
            <p className="font-body text-sm text-muted-foreground">
              {manual.length === 0 ? 'No saved customer profiles yet. Click Add Customer to create one.' : 'No customers match your search / filter.'}
            </p>
          </div>
        ) : (
          <div className="bg-card border border-border rounded-lg overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left p-3 font-heading text-xs uppercase tracking-wider text-muted-foreground">Customer</th>
                  <th className="text-left p-3 font-heading text-xs uppercase tracking-wider text-muted-foreground">Contact</th>
                  <th className="text-left p-3 font-heading text-xs uppercase tracking-wider text-muted-foreground">Tag</th>
                  <th className="text-left p-3 font-heading text-xs uppercase tracking-wider text-muted-foreground">Notes</th>
                  <th className="text-right p-3 font-heading text-xs uppercase tracking-wider text-muted-foreground">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredManual.map(c => (
                  <tr key={c.id} className="border-b border-border last:border-0 hover:bg-secondary/50 transition-colors">
                    <td className="p-3">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 bg-primary/10 rounded-full flex items-center justify-center font-heading font-bold text-primary">{(c.name || '?').charAt(0).toUpperCase()}</div>
                        <div>
                          <p className="font-body text-sm font-semibold text-foreground">{c.name}</p>
                          {c.address && <p className="font-body text-xs text-muted-foreground flex items-center gap-1"><MapPin className="w-3 h-3" /> {c.address}</p>}
                        </div>
                      </div>
                    </td>
                    <td className="p-3">
                      <p className="font-body text-xs text-muted-foreground flex items-center gap-1"><Phone className="w-3 h-3" /> +{c.phone}</p>
                      {c.email && <p className="font-body text-xs text-muted-foreground flex items-center gap-1 mt-0.5"><Mail className="w-3 h-3" /> {c.email}</p>}
                    </td>
                    <td className="p-3">
                      {c.tag && <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-medium">{c.tag}</span>}
                    </td>
                    <td className="p-3 max-w-xs">
                      <p className="font-body text-xs text-muted-foreground line-clamp-2">{c.notes}</p>
                    </td>
                    <td className="p-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button size="sm" variant="outline" onClick={() => openWhatsApp(c.name, c.phone)} className="gap-1.5 text-green-700 border-green-600/40 hover:bg-green-50">
                          <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                        </Button>
                        <Button size="icon" variant="ghost" onClick={() => openEdit(c)}><Pencil className="w-4 h-4" /></Button>
                        <Button size="icon" variant="ghost" onClick={() => deleteCustomer(c)}><Trash2 className="w-4 h-4 text-destructive" /></Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Imported Customers */}
      <section className="mb-10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
          <div>
            <h2 className="font-heading text-lg font-bold uppercase tracking-wider text-foreground">Imported Customers</h2>
            <p className="font-body text-xs text-muted-foreground mt-0.5">
              {importedCount.toLocaleString()} contacts imported from your phonebook
            </p>
          </div>
          <div className="relative">
            <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={importedSearch}
              onChange={e => setImportedSearch(e.target.value)}
              placeholder="Search name or phone…"
              className="pl-9 h-9 w-64"
            />
            {importedSearch && (
              <button onClick={() => setImportedSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
        {loadingImported ? (
          <p className="text-center py-6 text-muted-foreground text-sm">Loading…</p>
        ) : imported.length === 0 ? (
          <div className="text-center py-12 bg-card border border-border rounded-lg">
            <p className="font-body text-sm text-muted-foreground">No imported contacts match your search.</p>
          </div>
        ) : (
          <>
            <div className="bg-card border border-border rounded-lg overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left p-3 font-heading text-xs uppercase tracking-wider text-muted-foreground">Name</th>
                    <th className="text-left p-3 font-heading text-xs uppercase tracking-wider text-muted-foreground">Phone</th>
                    <th className="text-right p-3 font-heading text-xs uppercase tracking-wider text-muted-foreground">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {imported.map(c => (
                    <tr key={c.id} className="border-b border-border last:border-0 hover:bg-secondary/50 transition-colors">
                      <td className="p-3">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 bg-primary/10 rounded-full flex items-center justify-center font-heading font-bold text-primary">{(c.name || '?').charAt(0).toUpperCase()}</div>
                          <p className="font-body text-sm font-semibold text-foreground">{c.name || '—'}</p>
                        </div>
                      </td>
                      <td className="p-3">
                        <p className="font-body text-xs text-muted-foreground flex items-center gap-1"><Phone className="w-3 h-3" /> {c.phone}</p>
                      </td>
                      <td className="p-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button size="sm" variant="outline" onClick={() => openWhatsApp(c.name, c.phone)} className="gap-1.5 text-green-700 border-green-600/40 hover:bg-green-50">
                            <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                          </Button>
                          <Button size="icon" variant="ghost" onClick={() => deleteImported(c)}><Trash2 className="w-4 h-4 text-destructive" /></Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between mt-3">
              <p className="text-xs text-muted-foreground">
                Page {importedPage + 1} of {Math.max(1, Math.ceil(importedCount / IMPORTED_PAGE_SIZE))}
              </p>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={importedPage === 0} onClick={() => setImportedPage(p => Math.max(0, p - 1))}>Previous</Button>
                <Button size="sm" variant="outline" disabled={(importedPage + 1) * IMPORTED_PAGE_SIZE >= importedCount} onClick={() => setImportedPage(p => p + 1)}>Next</Button>
              </div>
            </div>
          </>
        )}
      </section>

      {/* From Orders */}
      <section>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
          <h2 className="font-heading text-lg font-bold uppercase tracking-wider text-foreground">From Orders</h2>
          <div className="relative">
            <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={orderSearch}
              onChange={e => setOrderSearch(e.target.value)}
              placeholder="Search name, phone, email…"
              className="pl-9 h-9 w-56"
            />
            {orderSearch && (
              <button onClick={() => setOrderSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
        {isLoading ? (
          <p className="text-center py-6 text-muted-foreground text-sm">Loading…</p>
        ) : filteredOrdersAgg.length === 0 ? (
          <div className="text-center py-12 bg-card border border-border rounded-lg">
            <p className="font-body text-sm text-muted-foreground">
              {ordersAgg.length === 0 ? 'No order-based customers yet' : 'No customers match your search.'}
            </p>
          </div>
        ) : (
          <div className="bg-card border border-border rounded-lg overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left p-3 font-heading text-xs uppercase tracking-wider text-muted-foreground">Customer</th>
                  <th className="text-left p-3 font-heading text-xs uppercase tracking-wider text-muted-foreground">Contact</th>
                  <th className="text-left p-3 font-heading text-xs uppercase tracking-wider text-muted-foreground">Orders</th>
                  <th className="text-left p-3 font-heading text-xs uppercase tracking-wider text-muted-foreground">Total Spent</th>
                  <th className="text-left p-3 font-heading text-xs uppercase tracking-wider text-muted-foreground">Last Order</th>
                  <th className="text-right p-3 font-heading text-xs uppercase tracking-wider text-muted-foreground">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrdersAgg.map(c => (
                  <tr key={(c.email || c.phone) + c.lastOrder} className="border-b border-border last:border-0 hover:bg-secondary/50 transition-colors">
                    <td className="p-3">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 bg-primary/10 rounded-full flex items-center justify-center font-heading font-bold text-primary">{c.name.charAt(0)}</div>
                        <div>
                          <p className="font-body text-sm font-semibold text-foreground">{c.name}</p>
                          <p className="font-body text-xs text-muted-foreground flex items-center gap-1"><MapPin className="w-3 h-3" /> {c.address}</p>
                        </div>
                      </div>
                    </td>
                    <td className="p-3">
                      {c.email && <p className="font-body text-xs text-muted-foreground flex items-center gap-1"><Mail className="w-3 h-3" /> {c.email}</p>}
                      <p className="font-body text-xs text-muted-foreground flex items-center gap-1 mt-0.5"><Phone className="w-3 h-3" /> {c.phone}</p>
                    </td>
                    <td className="p-3 font-body text-sm font-semibold text-foreground">{c.orders}</td>
                    <td className="p-3 font-body text-sm font-bold text-primary">{c.totalSpent} KWD</td>
                    <td className="p-3 font-body text-sm text-muted-foreground">{new Date(c.lastOrder).toLocaleDateString()}</td>
                    <td className="p-3 text-right">
                      <Button size="sm" variant="outline" onClick={() => openWhatsApp(c.name, c.phone)} className="gap-1.5 text-green-700 border-green-600/40 hover:bg-green-50">
                        <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Add / Edit Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Customer' : 'Add Customer'}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Name *</Label>
                <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Full name" />
              </div>
              <div>
                <Label>Phone *</Label>
                <Input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="965XXXXXXXX" />
              </div>
            </div>
            <div>
              <Label>Email</Label>
              <Input value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="customer@example.com" />
            </div>
            <div>
              <Label>Address</Label>
              <Input value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} placeholder="Area, block, street…" />
            </div>
            <div>
              <Label>Tag</Label>
              <Input value={form.tag} onChange={e => setForm({ ...form, tag: e.target.value })} placeholder="VIP, Wholesale, Friend…" />
            </div>
            <div>
              <Label>Notes</Label>
              <Textarea value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} rows={3} placeholder="Any notes about this customer" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button onClick={saveCustomer} className="gap-2"><Plus className="w-4 h-4" /> {editing ? 'Save' : 'Add'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Send WhatsApp Dialog */}
      <Dialog open={waOpen} onOpenChange={setWaOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Send WhatsApp to {waTarget?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-xs text-muted-foreground">Sending to +{waTarget?.phone}</p>
            <div>
              <Label className="text-xs uppercase tracking-wider">Template</Label>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {Object.keys(templates).map(key => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleTemplateChange(key)}
                    className={`px-3 py-1.5 rounded-md font-body text-xs font-medium border transition-colors ${
                      templateKey === key
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-card text-muted-foreground border-border hover:border-primary/30 hover:text-foreground'
                    }`}
                  >
                    {templateLabels[key]}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <Label className="text-xs uppercase tracking-wider">Message</Label>
              <Textarea
                value={message}
                onChange={e => setMessage(e.target.value)}
                rows={10}
                className="font-body text-sm mt-2"
                placeholder="Use {name} and {site} as placeholders"
              />
              <p className="text-[11px] text-muted-foreground mt-1">
                Placeholders: <code>{'{name}'}</code> and <code>{'{site}'}</code>
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setWaOpen(false)}>Cancel</Button>
            <Button onClick={sendWhatsApp} className="gap-2 bg-green-600 hover:bg-green-700 text-white">
              <Send className="w-4 h-4" /> Send via WhatsApp
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CustomersPage;

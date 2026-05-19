import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useSettings } from '@/hooks/useDatabase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Phone, MessageCircle, Trash2, Send, Search, X, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { logActivity } from '@/lib/activity-log';

const sanitizePhone = (p: string) => (p || '').replace(/[^\d]/g, '');

type ImportedCustomer = {
  id: string;
  name: string;
  phone: string;
  tag: string;
  notes: string;
  source: string;
  created_at: string;
};

const templates: Record<string, string> = {
  tiktok_old: `Hello {name}! 👋\n\nYou already bought shoes from us on TikTok — thank you for that trust! 🙏\n\nWe have exciting news: {site} is now LIVE on our own website! 🎉\n\n🛒 All top brands in one place — Nike, Adidas, Puma, Jordan & more\n⭐ Better quality, 100% authentic products\n🔥 New collections dropping every week\n🚚 FREE Delivery across Kuwait\n💵 Cash on Delivery available\n\nNo more scrolling TikTok — browse everything easily on our site:\n👉 https://srkcollection.shop/shop\n\nWe saved something special for our TikTok family. ❤️\n\n— {site} Team 🇰🇼`,
  intro: `Hello {name}! 👋\n\nThis is {site} — Kuwait's trusted store for authentic sports shoes. 👟\n\n🛒 Nike, Adidas, Puma, Jordan & more\n🚚 FREE Delivery across Kuwait\n💵 Cash on Delivery\n\nBrowse now 👉 https://srkcollection.shop/shop\n\n— {site} Team 🇰🇼`,
  sale: `Hi {name}! 🔥\n\nFLASH SALE at {site}! 🎉\n\nUp to 50% OFF on top sports shoes — Nike, Adidas, Puma & more.\n\n🚚 Free delivery across Kuwait\n💵 Cash on Delivery\n⏰ Limited time only!\n\nShop now: https://srkcollection.shop/shop\n\n— {site}`,
  new_arrival: `Hi {name}! 👟✨\n\nFresh new arrivals just landed at {site}!\n\nCheck out the latest Nike, Adidas & Puma collection — exclusive styles, limited stock.\n\n👉 https://srkcollection.shop/shop\n\nFree delivery + COD available 🇰🇼\n\n— {site}`,
  custom: '',
};

const templateLabels: Record<string, string> = {
  tiktok_old: '📱 TikTok → Website',
  intro: '👋 Intro Message',
  sale: '🔥 Flash Sale',
  new_arrival: '✨ New Arrivals',
  custom: '✍️ Custom',
};

const PAGE_SIZE = 50;

const ImportedCustomersPage = () => {
  const { data: settings } = useSettings();
  const siteName = settings?.site_name || 'SRK Collection';

  const [imported, setImported] = useState<ImportedCustomer[]>([]);
  const [count, setCount] = useState(0);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);

  const [waOpen, setWaOpen] = useState(false);
  const [waTarget, setWaTarget] = useState<{ name: string; phone: string } | null>(null);
  const [templateKey, setTemplateKey] = useState('tiktok_old');
  const [message, setMessage] = useState(templates.tiktok_old);

  // Add form
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', tag: '' });

  const load = async () => {
    setLoading(true);
    const from = page * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;
    let query = (supabase as any)
      .from('imported_customers')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, to);
    const s = search.trim();
    if (s) query = query.or(`name.ilike.%${s}%,phone.ilike.%${s}%`);
    const { data, error, count: c } = await query;
    if (error) toast.error(error.message);
    else {
      setImported((data || []) as ImportedCustomer[]);
      setCount(c || 0);
    }
    setLoading(false);
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [page]);
  useEffect(() => {
    const t = setTimeout(() => { setPage(0); load(); }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line
  }, [search]);

  const deleteCustomer = async (c: ImportedCustomer) => {
    if (!window.confirm(`Delete ${c.name || c.phone}?`)) return;
    const { error } = await (supabase as any).from('imported_customers').delete().eq('id', c.id);
    if (error) return toast.error(error.message);
    toast.success('Deleted');
    load();
  };

  const saveCustomer = async () => {
    if (!form.name.trim() && !form.phone.trim()) return toast.error('Name or phone required');
    const phone = sanitizePhone(form.phone);
    if (!phone) return toast.error('Valid phone required');
    const { error } = await (supabase as any).from('imported_customers').insert({
      name: form.name, phone, tag: form.tag, source: 'manual',
    });
    if (error) return toast.error(error.message);
    toast.success('Added');
    setAddOpen(false);
    setForm({ name: '', phone: '', tag: '' });
    setPage(0); load();
  };

  const openWhatsApp = (name: string, phone: string) => {
    const cleaned = sanitizePhone(phone);
    if (!cleaned) return toast.error('Invalid phone');
    setWaTarget({ name: name || 'Customer', phone: cleaned });
    setWaOpen(true);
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
      action: 'whatsapp.imported_send',
      entity_type: 'imported_customer',
      entity_id: waTarget.phone,
      description: `WhatsApp sent to imported ${waTarget.name} (${waTarget.phone}) — ${templateLabels[templateKey]}`,
    });
    setWaOpen(false);
  };

  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-3xl font-bold uppercase tracking-wider text-foreground">Imported Customers</h1>
          <p className="font-body text-sm text-muted-foreground mt-1">
            {count.toLocaleString()} contacts · separate marketing list (TikTok / phonebook imports)
          </p>
        </div>
        <Button onClick={() => setAddOpen(true)} className="gap-2">
          <Upload className="w-4 h-4" /> Add Contact
        </Button>
      </div>

      <div className="mb-3 flex justify-end">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search name or phone…"
            className="pl-9 h-9 w-64"
          />
          {search && (
            <button onClick={() => setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <p className="text-center py-6 text-muted-foreground text-sm">Loading…</p>
      ) : imported.length === 0 ? (
        <div className="text-center py-12 bg-card border border-border rounded-lg">
          <p className="font-body text-sm text-muted-foreground">No imported contacts found.</p>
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
                        <Button size="icon" variant="ghost" onClick={() => deleteCustomer(c)}><Trash2 className="w-4 h-4 text-destructive" /></Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 mt-3">
            <p className="text-xs text-muted-foreground">Page {page + 1} of {totalPages} · {count.toLocaleString()} contacts</p>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(0)}>« First</Button>
              <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(p => Math.max(0, p - 1))}>Previous</Button>
              <div className="flex items-center gap-1.5">
                <Label className="text-xs text-muted-foreground whitespace-nowrap">Go to</Label>
                <Input
                  type="number"
                  min={1}
                  max={totalPages}
                  defaultValue={page + 1}
                  key={page}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      const val = parseInt((e.target as HTMLInputElement).value, 10);
                      if (!isNaN(val) && val >= 1 && val <= totalPages) setPage(val - 1);
                      else toast.error(`Enter a page between 1 and ${totalPages}`);
                    }
                  }}
                  onBlur={e => {
                    const val = parseInt(e.target.value, 10);
                    if (!isNaN(val) && val >= 1 && val <= totalPages && val - 1 !== page) setPage(val - 1);
                  }}
                  className="h-8 w-20 text-center"
                />
                <span className="text-xs text-muted-foreground">/ {totalPages}</span>
              </div>
              <Button size="sm" variant="outline" disabled={(page + 1) * PAGE_SIZE >= count} onClick={() => setPage(p => p + 1)}>Next</Button>
              <Button size="sm" variant="outline" disabled={page >= totalPages - 1} onClick={() => setPage(totalPages - 1)}>Last »</Button>
            </div>
          </div>
        </>
      )}

      {/* Add Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Add Imported Contact</DialogTitle></DialogHeader>
          <div className="grid gap-3 py-2">
            <div><Label>Name</Label><Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></div>
            <div><Label>Phone *</Label><Input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="965XXXXXXXX" /></div>
            <div><Label>Tag</Label><Input value={form.tag} onChange={e => setForm({ ...form, tag: e.target.value })} placeholder="TikTok, Instagram…" /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button onClick={saveCustomer}>Add</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* WhatsApp Dialog */}
      <Dialog open={waOpen} onOpenChange={setWaOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Send WhatsApp to {waTarget?.name}</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-xs text-muted-foreground">Sending to +{waTarget?.phone}</p>
            <div>
              <Label className="text-xs uppercase tracking-wider">Template</Label>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {Object.keys(templates).map(key => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => { setTemplateKey(key); setMessage(templates[key] ?? ''); }}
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
              <Textarea value={message} onChange={e => setMessage(e.target.value)} rows={10} className="font-body text-sm mt-2" placeholder="Use {name} and {site} as placeholders" />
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

export default ImportedCustomersPage;

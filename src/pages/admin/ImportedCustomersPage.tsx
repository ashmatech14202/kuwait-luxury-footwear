import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useSettings } from '@/hooks/useDatabase';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Phone, MessageCircle, Trash2, Send, Search, X, Upload, Cloud, Users, CheckCircle2, RotateCcw, ListPlus, Filter } from 'lucide-react';
import { toast } from 'sonner';
import { logActivity } from '@/lib/activity-log';
import { sendViaCloudAPI } from '@/lib/whatsapp-send';
import { buildBulkTemplatePayload } from '@/lib/whatsapp-template-payload';

const sanitizePhone = (p: string) => (p || '').replace(/[^\d]/g, '');

type ImportedCustomer = {
  id: string;
  name: string;
  phone: string;
  tag: string;
  notes: string;
  source: string;
  created_at: string;
  last_messaged_at: string | null;
  message_count: number;
};

type FilterMode = 'all' | 'unmessaged' | 'messaged';
type SelectedRec = { id: string; name: string; phone: string };


// Templates use SAME keys as Bulk page so Cloud API can map to approved templates.
const templates: Record<string, string> = {
  elite: `Hello {name}! 👑\n\nYou are one of our Elite Customers at {site} — thank you for trusting us!\n\n🎁 NEW ARRIVALS just dropped\n🔥 LIMITED-TIME DEALS for loyal customers\n🚚 FREE Delivery across Kuwait\n💵 Cash on Delivery available\n\nVisit: https://srkcollection.shop/shop`,
  sale: `Hi {name}! 🔥\n\nFLASH SALE at {site} — up to 50% OFF on Nike, Adidas, Puma and more.\n\n🚚 Free delivery across Kuwait\n💵 Cash on Delivery\n⏰ Limited time only!\n\nShop now: https://srkcollection.shop/shop`,
  new_arrival: `Hi {name}! ✨\n\nFresh new arrivals just landed at {site}!\n\nCheck out the latest Nike, Adidas and Puma collection — exclusive styles, limited stock.\n\nhttps://srkcollection.shop/shop\n\nFree delivery + COD available 🇰🇼`,
  first_order: `Hi {name}! 🎉\n\nWelcome to the {site} family! Thank you for your first order — we're preparing it with extra care.\n\nUse code WELCOME20 for 20% OFF your next order.\n\nBrowse more: https://srkcollection.shop/shop`,
  abandoned_cart: `Hi {name}! 👋\n\nYour cart at {site} is still waiting for you!\n\n🚚 FREE Delivery across Kuwait\n💵 Cash on Delivery available\n🔥 Stocks are limited\n\nComplete your order: https://srkcollection.shop/shop`,
  referral: `Hi {name}! 💙\n\nShare {site} and earn rewards!\n\nRefer a friend and both of you get:\n🎁 15% OFF your next order\n🚚 FREE delivery on referral orders\n\nhttps://srkcollection.shop/shop`,
  weekend_special: `Hi {name}! 🌟\n\nWEEKEND SPECIAL at {site} — BUY 2 GET 1 FREE on selected Nike, Adidas, Puma!\n\n🚚 FREE delivery across Kuwait\n💵 Cash on Delivery\n⏰ Ends Sunday midnight!\n\nhttps://srkcollection.shop/shop`,
  restock: `Hi {name}! 📦\n\nGREAT NEWS — the sizes you were looking for are BACK IN STOCK at {site}!\n\n👟 All sizes available\n🚚 FREE Delivery across Kuwait\n💵 Cash on Delivery\n\nShop now: https://srkcollection.shop/shop`,
  custom: '',
};

const templateLabels: Record<string, string> = {
  elite: '👑 Elite Customer',
  sale: '🔥 Flash Sale',
  new_arrival: '✨ New Arrivals',
  first_order: '🎉 First Order Welcome',
  abandoned_cart: '🛒 Abandoned Cart',
  referral: '💙 Refer & Earn',
  weekend_special: '🌟 Weekend Special',
  restock: '📦 Back In Stock',
  custom: '✍️ Custom (WhatsApp Web only)',
};

const PAGE_SIZE = 50;

const ImportedCustomersPage = () => {
  const { data: settings } = useSettings();
  const siteName = settings?.site_name || 'SRK Collection';
  const cloudEnabled = !!(settings as any)?.whatsapp_cloud_enabled
    && !!(settings as any)?.whatsapp_phone_number_id
    && !!(settings as any)?.whatsapp_access_token;

  const [imported, setImported] = useState<ImportedCustomer[]>([]);
  const [count, setCount] = useState(0);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [useCloud, setUseCloud] = useState(cloudEnabled);
  useEffect(() => { setUseCloud(cloudEnabled); }, [cloudEnabled]);

  const [filterMode, setFilterMode] = useState<FilterMode>('unmessaged');
  const [selected, setSelected] = useState<Map<string, SelectedRec>>(new Map());
  const [batchSize, setBatchSize] = useState<number>(1000);
  const [batching, setBatching] = useState(false);

  const [waOpen, setWaOpen] = useState(false);
  const [waTarget, setWaTarget] = useState<{ id?: string; name: string; phone: string } | null>(null);
  const [templateKey, setTemplateKey] = useState('elite');
  const [message, setMessage] = useState(templates.elite);


  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkTemplateKey, setBulkTemplateKey] = useState('elite');
  const [bulkMessage, setBulkMessage] = useState(templates.elite);
  const [sending, setSending] = useState(false);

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
      .order('last_messaged_at', { ascending: true, nullsFirst: true })
      .order('created_at', { ascending: false })
      .range(from, to);
    const s = search.trim();
    if (s) query = query.or(`name.ilike.%${s}%,phone.ilike.%${s}%`);
    if (filterMode === 'unmessaged') query = query.is('last_messaged_at', null);
    if (filterMode === 'messaged') query = query.not('last_messaged_at', 'is', null);
    const { data, error, count: c } = await query;
    if (error) toast.error(error.message);
    else {
      setImported((data || []) as ImportedCustomer[]);
      setCount(c || 0);
    }
    setLoading(false);
  };


  useEffect(() => { load(); /* eslint-disable-next-line */ }, [page, filterMode]);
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

  const renderMessage = (text: string, name: string) =>
    text.replace(/\{name\}/g, name || 'Customer').replace(/\{site\}/g, siteName);

  const openWhatsApp = (name: string, phone: string) => {
    const cleaned = sanitizePhone(phone);
    if (!cleaned) return toast.error('Invalid phone');
    setWaTarget({ name: name || 'Customer', phone: cleaned });
    setWaOpen(true);
  };

  const sendWhatsApp = async () => {
    if (!waTarget) return;
    const rendered = renderMessage(message, waTarget.name);
    if (!rendered.trim()) return toast.error('Message is empty');

    if (useCloud) {
      const payload = buildBulkTemplatePayload(templateKey, waTarget.name);
      if (!payload) {
        toast.error(`${templateLabels[templateKey]} is not an approved Cloud API template. Pick an approved template or turn off Cloud API.`);
        return;
      }
      const res = await sendViaCloudAPI({
        phone: waTarget.phone,
        text: rendered,
        customerName: waTarget.name,
        ...payload,
      });
      if (!res.ok) {
        toast.error(`Cloud API failed: ${res.error}`);
        return;
      }
      toast.success('Sent via WhatsApp Cloud API');
      logActivity({
        action: 'whatsapp.imported_send_cloud',
        entity_type: 'imported_customer',
        entity_id: waTarget.phone,
        description: `Cloud API → imported ${waTarget.name} (${waTarget.phone}) — ${templateLabels[templateKey]}`,
      });
    } else {
      const url = `https://wa.me/${waTarget.phone}?text=${encodeURIComponent(rendered)}`;
      window.open(url, '_blank', 'noopener,noreferrer');
      logActivity({
        action: 'whatsapp.imported_send',
        entity_type: 'imported_customer',
        entity_id: waTarget.phone,
        description: `WhatsApp Web → imported ${waTarget.name} (${waTarget.phone}) — ${templateLabels[templateKey]}`,
      });
    }
    await markMessaged([waTarget.phone]);
    setWaOpen(false);
    load();
  };


  const toggle = (c: ImportedCustomer) => {
    setSelected(prev => {
      const next = new Map(prev);
      next.has(c.phone) ? next.delete(c.phone) : next.set(c.phone, { id: c.id, name: c.name, phone: c.phone });
      return next;
    });
  };

  const toggleAllOnPage = () => {
    setSelected(prev => {
      const next = new Map(prev);
      const allSelected = imported.every(c => next.has(c.phone));
      if (allSelected) imported.forEach(c => next.delete(c.phone));
      else imported.forEach(c => next.set(c.phone, { id: c.id, name: c.name, phone: c.phone }));
      return next;
    });
  };

  const clearSelection = () => setSelected(new Map());

  // Select the next N unmessaged contacts (across all pages)
  const selectNextBatch = async () => {
    const n = Math.max(1, Math.min(5000, Number(batchSize) || 1000));
    setBatching(true);
    try {
      const { data, error } = await (supabase as any)
        .from('imported_customers')
        .select('id,name,phone')
        .is('last_messaged_at', null)
        .order('created_at', { ascending: false })
        .limit(n);
      if (error) throw error;
      const rows = (data || []) as SelectedRec[];
      if (rows.length === 0) {
        toast.info('No unmessaged contacts left');
      } else {
        setSelected(prev => {
          const next = new Map(prev);
          for (const r of rows) if (sanitizePhone(r.phone)) next.set(r.phone, r);
          return next;
        });
        toast.success(`Selected ${rows.length} unmessaged contacts`);
      }
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setBatching(false);
    }
  };

  const markMessaged = async (phones: string[]) => {
    if (phones.length === 0) return;
    const now = new Date().toISOString();
    const chunkSize = 200;
    for (let i = 0; i < phones.length; i += chunkSize) {
      const chunk = phones.slice(i, i + chunkSize);
      // Fetch current counts, then update in bulk
      const { data: rows } = await (supabase as any)
        .from('imported_customers')
        .select('id,message_count')
        .in('phone', chunk);
      if (rows && rows.length > 0) {
        await Promise.all(
          (rows as { id: string; message_count: number }[]).map(r =>
            (supabase as any)
              .from('imported_customers')
              .update({ last_messaged_at: now, message_count: (r.message_count || 0) + 1 })
              .eq('id', r.id)
          )
        );
      }
    }
  };


  const sendBulk = async () => {
    const pending = Array.from(selected.values()).filter(c => sanitizePhone(c.phone));
    if (pending.length === 0) return toast.info('No selected recipients');

    if (useCloud) {
      const payload = buildBulkTemplatePayload(bulkTemplateKey, 'Customer');
      if (!payload) {
        toast.error(`${templateLabels[bulkTemplateKey]} is not an approved Cloud API template.`);
        return;
      }
      if (!window.confirm(`Send ${pending.length} messages via WhatsApp Cloud API?`)) return;
      setSending(true);
      toast.info(`Sending ${pending.length}…`);
      let ok = 0, fail = 0;
      const succeededPhones: string[] = [];
      for (const c of pending) {
        const namePayload = buildBulkTemplatePayload(bulkTemplateKey, c.name || 'Customer')!;
        const res = await sendViaCloudAPI({
          phone: sanitizePhone(c.phone),
          text: renderMessage(bulkMessage, c.name),
          customerName: c.name,
          ...namePayload,
        });
        if (res.ok) { ok++; succeededPhones.push(c.phone); } else { fail++; }
        await new Promise(r => setTimeout(r, 220));
      }
      await markMessaged(succeededPhones);
      setSending(false);
      toast.success(`Done — ${ok} sent, ${fail} failed`);
      logActivity({
        action: 'whatsapp.imported_bulk_cloud',
        entity_type: 'imported_customer',
        entity_id: 'bulk',
        description: `Cloud API bulk to ${pending.length} imported — ${templateLabels[bulkTemplateKey]} (ok ${ok}, fail ${fail})`,
      });
      setBulkOpen(false);
      clearSelection();
      load();
      return;
    }

    if (!window.confirm(`Open ${pending.length} WhatsApp tabs? Browser may block — allow popups for this site.`)) return;
    pending.forEach((c, i) => {
      setTimeout(() => {
        const url = `https://wa.me/${sanitizePhone(c.phone)}?text=${encodeURIComponent(renderMessage(bulkMessage, c.name))}`;
        window.open(url, '_blank', 'noopener,noreferrer');
      }, i * 600);
    });
    // Optimistically mark all as messaged (web mode doesn't confirm delivery)
    await markMessaged(pending.map(c => c.phone));
    toast.success(`Opening ${pending.length} WhatsApp chats…`);
    setBulkOpen(false);
    clearSelection();
    load();
  };


  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const selectedCount = selected.size;
  const pageSelectedAll = imported.length > 0 && imported.every(c => selected.has(c.phone));


  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-3xl font-bold uppercase tracking-wider text-foreground">Imported Customers</h1>
          <p className="font-body text-sm text-muted-foreground mt-1">
            {count.toLocaleString()} contacts · separate marketing list (TikTok / phonebook imports)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {cloudEnabled && (
            <label className="flex items-center gap-2 px-3 py-1.5 rounded-md border border-border bg-card cursor-pointer">
              <Cloud className="w-4 h-4 text-primary" />
              <span className="text-xs font-medium">Cloud API</span>
              <Checkbox checked={useCloud} onCheckedChange={v => setUseCloud(!!v)} />
            </label>
          )}
          <Button
            variant="outline"
            disabled={selectedCount === 0}
            onClick={() => { setBulkMessage(templates[bulkTemplateKey] || ''); setBulkOpen(true); }}
            className="gap-2"
          >
            <Users className="w-4 h-4" /> Send to {selectedCount} selected
          </Button>
          <Button onClick={() => setAddOpen(true)} className="gap-2">
            <Upload className="w-4 h-4" /> Add Contact
          </Button>
        </div>
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 border border-border rounded-md bg-card p-0.5">
            <Filter className="w-3.5 h-3.5 text-muted-foreground ml-2" />
            {(['unmessaged','all','messaged'] as FilterMode[]).map(m => (
              <button
                key={m}
                onClick={() => { setFilterMode(m); setPage(0); }}
                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                  filterMode === m ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {m === 'unmessaged' ? 'Not messaged' : m === 'messaged' ? 'Messaged' : 'All'}
              </button>
            ))}
          </div>
          <Button size="sm" variant="outline" onClick={toggleAllOnPage}>
            {pageSelectedAll ? 'Deselect page' : 'Select page'}
          </Button>
          <div className="flex items-center gap-1">
            <Input
              type="number"
              min={1}
              max={5000}
              value={batchSize}
              onChange={e => setBatchSize(Number(e.target.value) || 1000)}
              className="h-8 w-20"
            />
            <Button size="sm" variant="default" disabled={batching} onClick={selectNextBatch} className="gap-1">
              <ListPlus className="w-3.5 h-3.5" /> {batching ? 'Loading…' : `Pick next ${batchSize}`}
            </Button>
          </div>
          {selectedCount > 0 && (
            <Button size="sm" variant="ghost" onClick={clearSelection} className="gap-1">
              <RotateCcw className="w-3.5 h-3.5" /> Clear ({selectedCount})
            </Button>
          )}
        </div>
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
                  <th className="p-3 w-10"></th>
                  <th className="text-left p-3 font-heading text-xs uppercase tracking-wider text-muted-foreground">Name</th>
                  <th className="text-left p-3 font-heading text-xs uppercase tracking-wider text-muted-foreground">Phone</th>
                  <th className="text-right p-3 font-heading text-xs uppercase tracking-wider text-muted-foreground">Actions</th>
                </tr>
              </thead>
              <tbody>
                {imported.map(c => {
                  const isMessaged = !!c.last_messaged_at;
                  return (
                  <tr key={c.id} className={`border-b border-border last:border-0 transition-colors ${isMessaged ? 'bg-green-50/40' : 'hover:bg-secondary/50'}`}>
                    <td className="p-3">
                      <Checkbox checked={selected.has(c.phone)} onCheckedChange={() => toggle(c)} />
                    </td>
                    <td className="p-3">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 bg-primary/10 rounded-full flex items-center justify-center font-heading font-bold text-primary">{(c.name || '?').charAt(0).toUpperCase()}</div>
                        <div>
                          <p className="font-body text-sm font-semibold text-foreground">{c.name || '—'}</p>
                          {isMessaged && (
                            <p className="text-[10px] text-green-700 flex items-center gap-1 mt-0.5">
                              <CheckCircle2 className="w-3 h-3" /> Sent {new Date(c.last_messaged_at!).toLocaleDateString()} · {c.message_count}×
                            </p>
                          )}
                        </div>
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
                  );
                })}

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

      {/* Single WhatsApp Dialog */}
      <Dialog open={waOpen} onOpenChange={setWaOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Send WhatsApp to {waTarget?.name}</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2">
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground">Sending to +{waTarget?.phone}</p>
              {cloudEnabled && (
                <label className="flex items-center gap-2 text-xs">
                  <Cloud className="w-3.5 h-3.5 text-primary" /> Cloud API
                  <Checkbox checked={useCloud} onCheckedChange={v => setUseCloud(!!v)} />
                </label>
              )}
            </div>
            <div>
              <Label className="text-xs uppercase tracking-wider">Template {useCloud && <span className="text-[10px] text-primary">(approved only)</span>}</Label>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {Object.keys(templates).map(key => {
                  const cloudOk = !!buildBulkTemplatePayload(key, 'x');
                  const disabled = useCloud && !cloudOk;
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={disabled}
                      onClick={() => { setTemplateKey(key); setMessage(templates[key] ?? ''); }}
                      className={`px-3 py-1.5 rounded-md font-body text-xs font-medium border transition-colors ${
                        templateKey === key
                          ? 'bg-primary text-primary-foreground border-primary'
                          : disabled
                            ? 'bg-muted/40 text-muted-foreground/50 border-border cursor-not-allowed'
                            : 'bg-card text-muted-foreground border-border hover:border-primary/30 hover:text-foreground'
                      }`}
                    >
                      {templateLabels[key]}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <Label className="text-xs uppercase tracking-wider">Message</Label>
              <Textarea value={message} onChange={e => setMessage(e.target.value)} rows={10} className="font-body text-sm mt-2" placeholder="Use {name} and {site} as placeholders" />
              <p className="text-[11px] text-muted-foreground mt-1">
                Placeholders: <code>{'{name}'}</code> and <code>{'{site}'}</code>
                {useCloud && ' · Cloud API will send the approved template body — this preview is shown for reference.'}
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setWaOpen(false)}>Cancel</Button>
            <Button onClick={sendWhatsApp} className="gap-2 bg-green-600 hover:bg-green-700 text-white">
              <Send className="w-4 h-4" /> {useCloud ? 'Send via Cloud API' : 'Open WhatsApp Web'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Dialog */}
      <Dialog open={bulkOpen} onOpenChange={setBulkOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Send to {selectedCount} selected contacts</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2">
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground">Selection on current page only.</p>
              {cloudEnabled && (
                <label className="flex items-center gap-2 text-xs">
                  <Cloud className="w-3.5 h-3.5 text-primary" /> Cloud API
                  <Checkbox checked={useCloud} onCheckedChange={v => setUseCloud(!!v)} />
                </label>
              )}
            </div>
            <div>
              <Label className="text-xs uppercase tracking-wider">Template {useCloud && <span className="text-[10px] text-primary">(approved only)</span>}</Label>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {Object.keys(templates).map(key => {
                  const cloudOk = !!buildBulkTemplatePayload(key, 'x');
                  const disabled = useCloud && !cloudOk;
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={disabled}
                      onClick={() => { setBulkTemplateKey(key); setBulkMessage(templates[key] ?? ''); }}
                      className={`px-3 py-1.5 rounded-md font-body text-xs font-medium border transition-colors ${
                        bulkTemplateKey === key
                          ? 'bg-primary text-primary-foreground border-primary'
                          : disabled
                            ? 'bg-muted/40 text-muted-foreground/50 border-border cursor-not-allowed'
                            : 'bg-card text-muted-foreground border-border hover:border-primary/30 hover:text-foreground'
                      }`}
                    >
                      {templateLabels[key]}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <Label className="text-xs uppercase tracking-wider">Message preview</Label>
              <Textarea value={bulkMessage} onChange={e => setBulkMessage(e.target.value)} rows={8} className="font-body text-sm mt-2" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={sending} onClick={() => setBulkOpen(false)}>Cancel</Button>
            <Button onClick={sendBulk} disabled={sending} className="gap-2 bg-green-600 hover:bg-green-700 text-white">
              <Send className="w-4 h-4" /> {sending ? 'Sending…' : useCloud ? `Send to ${selectedCount} via Cloud API` : `Open ${selectedCount} chats`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ImportedCustomersPage;

import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { fetchAllRowsChunked } from '@/lib/fetch-all';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Send, CheckCircle2, Users, MessageCircle, RefreshCw, Cloud } from 'lucide-react';
import { toast } from 'sonner';
import { logActivity } from '@/lib/activity-log';
import { sendViaCloudAPI } from '@/lib/whatsapp-send';
import { buildBulkTemplatePayload } from '@/lib/whatsapp-template-payload';
import { useSettings } from '@/hooks/useDatabase';

type Lead = {
  phone: string;
  customer_name: string | null;
  last_message_at: string;
  last_message_preview: string | null;
  last_direction: string | null;
  unread_count: number;
  label: string | null;
  source: string | null;
};

const bulkTemplateLabels: Record<string, string> = {
  elite: '👑 Elite Customer',
  sale: '🔥 Flash Sale',
  new_arrival: '✨ New Arrivals',
  video_review: '🎥 Video Review Offer',
  first_order: '🎉 First Order Welcome',
  abandoned_cart: '🛒 Abandoned Cart',
  referral: '💙 Refer & Earn',
  weekend_special: '🌟 Weekend Special',
  restock: '📦 Back In Stock',
};

const sanitizePhone = (p: string) => (p || '').replace(/[^\d]/g, '');

const WhatsAppLeadsPage = () => {
  const { data: settings } = useSettings();
  const cloudEnabled = !!(settings as any)?.whatsapp_cloud_enabled
    && !!(settings as any)?.whatsapp_phone_number_id
    && !!(settings as any)?.whatsapp_access_token;

  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'unread' | 'inbound' | 'ads'>('all');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [sent, setSent] = useState<Set<string>>(new Set());
  const [templateKey, setTemplateKey] = useState<string>('elite');
  const [sending, setSending] = useState(false);

  const load = async () => {
    setLoading(true);
    const { data: leadIds, error: rpcErr } = await supabase.rpc('get_lead_conversations');
    if (rpcErr) {
      toast.error('Failed to load leads');
      setLoading(false);
      return;
    }
    const ids = (leadIds || []).map((r: any) => r.conversation_id);
    if (ids.length === 0) {
      setLeads([]);
      setLoading(false);
      return;
    }
    let data: any[] = [];
    try {
      data = await fetchAllRowsChunked<any>(ids, (chunk, from, to) =>
        supabase
          .from('whatsapp_conversations')
          .select('phone, customer_name, last_message_at, last_message_preview, last_direction, unread_count, label, source, last_inbound_at')
          .in('id', chunk)
          .order('last_message_at', { ascending: false })
          .range(from, to)
      );
    } catch (e: any) {
      toast.error('Failed to load leads');
      setLoading(false);
      return;
    }
    const map = new Map<string, Lead>();
    for (const row of (data || []) as Lead[]) {
      const key = sanitizePhone(row.phone);
      if (!key) continue;
      if (!map.has(key)) map.set(key, { ...row, phone: key });
    }
    setLeads(Array.from(map.values()));
    setLoading(false);
  };



  useEffect(() => {
    load();
    let timer: any = null;
    const ch = supabase
      .channel('wa_leads_realtime')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'whatsapp_conversations' }, () => {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => load(), 3000);
      })
      .subscribe();
    return () => { if (timer) clearTimeout(timer); supabase.removeChannel(ch); };
  }, []);


  const filtered = useMemo(() => {
    return leads.filter(l => {
      if (filter === 'unread' && (l.unread_count || 0) === 0) return false;
      if (filter === 'inbound' && l.last_direction !== 'inbound') return false;
      if (filter === 'ads' && !(l.source && l.source.toLowerCase().includes('fb'))) return false;
      if (search) {
        const q = search.toLowerCase();
        if (!l.phone.includes(q) && !(l.customer_name || '').toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [leads, search, filter]);

  useEffect(() => {
    setSelected(new Set(filtered.map(l => l.phone)));
  }, [filtered]);

  const toggle = (phone: string) => {
    const next = new Set(selected);
    next.has(phone) ? next.delete(phone) : next.add(phone);
    setSelected(next);
  };

  const sendOne = async (l: Lead) => {
    const tpl = buildBulkTemplatePayload(templateKey, l.customer_name || 'Customer');
    if (!tpl) {
      toast.error('Template not mapped to an approved Cloud API template.');
      return false;
    }
    const res = await sendViaCloudAPI({
      phone: l.phone,
      text: '',
      customerName: l.customer_name || 'Customer',
      ...tpl,
    });
    if (res.ok) {
      setSent(prev => new Set(prev).add(l.phone));
      logActivity({
        action: 'whatsapp.lead_bulk_send', entity_type: 'wa_lead', entity_id: l.phone,
        description: `WA Lead → ${l.customer_name || 'Customer'} (${l.phone}) — ${bulkTemplateLabels[templateKey]}`,
      });
      return true;
    }
    toast.error(`${l.customer_name || l.phone}: ${res.error}`);
    return false;
  };

  const sendAll = async () => {
    if (!cloudEnabled) {
      toast.error('WhatsApp Cloud API not configured. Enable it in Settings.');
      return;
    }
    const pending = filtered.filter(l => selected.has(l.phone) && !sent.has(l.phone));
    if (pending.length === 0) return toast.info('No pending recipients');
    if (!window.confirm(`Send "${bulkTemplateLabels[templateKey]}" to ${pending.length} WhatsApp leads?`)) return;
    setSending(true);
    toast.info(`Sending ${pending.length}…`);
    let ok = 0, fail = 0;
    for (const l of pending) {
      const success = await sendOne(l);
      success ? ok++ : fail++;
      await new Promise(r => setTimeout(r, 250));
    }
    setSending(false);
    toast.success(`Done — ${ok} sent, ${fail} failed`);
  };

  const selectedCount = filtered.filter(l => selected.has(l.phone)).length;
  const pendingCount = filtered.filter(l => selected.has(l.phone) && !sent.has(l.phone)).length;

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="font-heading text-2xl md:text-3xl font-bold uppercase tracking-wider text-foreground">WhatsApp Leads</h1>
          <p className="font-body text-sm text-muted-foreground mt-1">
            All unique numbers that messaged us on WhatsApp. New numbers auto-add. {leads.length} unique leads.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load} className="gap-2">
          <RefreshCw className="w-4 h-4" /> Refresh
        </Button>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1 space-y-4">
          <div className="bg-card border border-border rounded-lg p-5">
            <Label className="font-body text-xs uppercase tracking-wider">Approved Template</Label>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {Object.keys(bulkTemplateLabels).map(key => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTemplateKey(key)}
                  className={`px-3 py-1.5 rounded-md font-body text-xs font-medium border transition-colors ${
                    templateKey === key
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-card text-muted-foreground border-border hover:border-primary/30 hover:text-foreground'
                  }`}
                >
                  {bulkTemplateLabels[key]}
                </button>
              ))}
            </div>
            <p className="font-body text-xs text-muted-foreground mt-3">
              Cloud API uses approved Meta templates — bypasses the 24h reply window.
            </p>
          </div>

          <div className="bg-card border border-border rounded-lg p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-body text-sm text-muted-foreground">Selected</span>
              <span className="font-heading text-lg font-bold text-foreground">{selectedCount}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-body text-sm text-muted-foreground">Sent</span>
              <span className="font-heading text-lg font-bold text-green-600">{sent.size}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-body text-sm text-muted-foreground">Pending</span>
              <span className="font-heading text-lg font-bold text-amber-600">{pendingCount}</span>
            </div>
            <Button
              onClick={sendAll}
              disabled={pendingCount === 0 || sending || !cloudEnabled}
              className="w-full gap-2 bg-green-600 hover:bg-green-700 text-white mt-2"
            >
              <Cloud className="w-4 h-4" />
              {sending ? 'Sending…' : `Send via Cloud API (${pendingCount})`}
            </Button>
            {!cloudEnabled && (
              <p className="text-[11px] text-amber-600">⚠ WhatsApp Cloud API not configured in Settings.</p>
            )}
            {sent.size > 0 && (
              <Button variant="outline" onClick={() => setSent(new Set())} className="w-full gap-2">
                Reset sent list
              </Button>
            )}
          </div>
        </div>

        <div className="lg:col-span-2 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Input placeholder="Search name or phone…" value={search} onChange={e => setSearch(e.target.value)} className="max-w-xs" />
            <div className="flex gap-1.5">
              {(['all', 'unread', 'inbound', 'ads'] as const).map(f => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={`px-3 py-1.5 rounded-md font-body text-xs font-medium border capitalize transition-colors ${
                    filter === f ? 'bg-primary text-primary-foreground border-primary' : 'bg-card text-muted-foreground border-border hover:text-foreground'
                  }`}
                >
                  {f === 'ads' ? 'FB Ads' : f}
                </button>
              ))}
            </div>
            <div className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
              <Users className="w-3.5 h-3.5" /> {filtered.length} leads
            </div>
          </div>

          <div className="bg-card border border-border rounded-lg overflow-hidden">
            <div className="max-h-[640px] overflow-y-auto divide-y divide-border">
              {loading ? (
                <p className="p-6 text-center text-sm text-muted-foreground">Loading…</p>
              ) : filtered.length === 0 ? (
                <p className="p-6 text-center text-sm text-muted-foreground">No WhatsApp leads yet.</p>
              ) : filtered.map(l => {
                const isSelected = selected.has(l.phone);
                const isSent = sent.has(l.phone);
                return (
                  <div key={l.phone} className={`flex items-center gap-3 p-3 hover:bg-secondary/30 ${isSent ? 'opacity-60' : ''}`}>
                    <Checkbox checked={isSelected} onCheckedChange={() => toggle(l.phone)} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-body text-sm font-semibold text-foreground truncate">{l.customer_name || 'Unknown'}</p>
                        {(l.unread_count || 0) > 0 && (
                          <span className="text-[10px] bg-green-600 text-white px-1.5 py-0.5 rounded-full font-bold">{l.unread_count} new</span>
                        )}
                        {l.label && (
                          <span className="text-[10px] bg-primary/10 text-primary px-1.5 py-0.5 rounded-full">{l.label}</span>
                        )}
                        {l.source && l.source.toLowerCase().includes('fb') && (
                          <span className="text-[10px] bg-blue-600 text-white px-1.5 py-0.5 rounded-full">FB Ads</span>
                        )}
                      </div>
                      <p className="font-body text-xs text-muted-foreground truncate">
                        +{l.phone} · {new Date(l.last_message_at).toLocaleString()}
                      </p>
                      {l.last_message_preview && (
                        <p className="font-body text-xs text-muted-foreground/80 truncate italic">"{l.last_message_preview}"</p>
                      )}
                    </div>
                    {isSent ? (
                      <span className="flex items-center gap-1 text-xs text-green-600 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Sent
                      </span>
                    ) : (
                      <Button size="sm" variant="outline" disabled={!cloudEnabled || sending} onClick={() => sendOne(l)} className="gap-1.5 text-green-700 border-green-600/40 hover:bg-green-50">
                        <MessageCircle className="w-3.5 h-3.5" /> Send
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default WhatsAppLeadsPage;

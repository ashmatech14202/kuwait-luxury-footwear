import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { fetchAllRows } from '@/lib/fetch-all';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DollarSign, Send, CheckCircle2, XCircle, Users, RefreshCw, Download } from 'lucide-react';
import { toast } from 'sonner';

type Row = {
  id: string;
  phone: string;
  template_name: string | null;
  status: string | null;
  created_at: string;
};

const COST_KEY = 'wa_marketing_cost_per_msg_usd';
const DEFAULT_COST = 0.0573; // Meta Kuwait marketing conversation indicative rate (USD)

const successStatuses = new Set(['sent', 'delivered', 'read']);

export default function WhatsAppMarketingReportPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [costPerMsg, setCostPerMsg] = useState<number>(() => {
    const v = parseFloat(localStorage.getItem(COST_KEY) || '');
    return Number.isFinite(v) && v > 0 ? v : DEFAULT_COST;
  });
  const today = new Date().toISOString().slice(0, 10);
  const monthAgo = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const [from, setFrom] = useState(monthAgo);
  const [to, setTo] = useState(today);
  const [nameMap, setNameMap] = useState<Record<string, string>>({});

  const saveCost = (v: number) => {
    setCostPerMsg(v);
    localStorage.setItem(COST_KEY, String(v));
  };

  const load = async () => {
    setLoading(true);
    const fromIso = new Date(from + 'T00:00:00').toISOString();
    const toIso = new Date(to + 'T23:59:59').toISOString();
    let data: Row[] = [];
    try {
      data = await fetchAllRows<Row>((f, t) =>
        supabase
          .from('whatsapp_messages')
          .select('id, phone, template_name, status, created_at')
          .eq('direction', 'outbound')
          .not('template_name', 'is', null)
          .gte('created_at', fromIso)
          .lte('created_at', toIso)
          .order('created_at', { ascending: false })
          .range(f, t)
      , { maxRows: 100000 });
    } catch (e: any) {
      toast.error('Failed to load report');
      setLoading(false);
      return;
    }
    setRows(data);

    // Pull customer names from conversations
    const phones = Array.from(new Set((data || []).map((r: any) => r.phone))).filter(Boolean);
    if (phones.length) {
      const { data: convos } = await supabase
        .from('whatsapp_conversations')
        .select('phone, customer_name')
        .in('phone', phones);
      const m: Record<string, string> = {};
      (convos || []).forEach((c: any) => { if (c.customer_name) m[c.phone] = c.customer_name; });
      setNameMap(m);
    }
    setLoading(false);
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  const stats = useMemo(() => {
    const totalAttempts = rows.length;
    const successful = rows.filter(r => successStatuses.has((r.status || '').toLowerCase())).length;
    const failed = rows.filter(r => (r.status || '').toLowerCase() === 'failed').length;
    const uniqueNumbers = new Set(rows.map(r => r.phone)).size;
    const billUsd = successful * costPerMsg;
    return { totalAttempts, successful, failed, uniqueNumbers, billUsd };
  }, [rows, costPerMsg]);

  const byTemplate = useMemo(() => {
    const m = new Map<string, { sent: number; failed: number }>();
    for (const r of rows) {
      const k = r.template_name || '(unknown)';
      if (!m.has(k)) m.set(k, { sent: 0, failed: 0 });
      const o = m.get(k)!;
      if (successStatuses.has((r.status || '').toLowerCase())) o.sent++;
      else if ((r.status || '').toLowerCase() === 'failed') o.failed++;
    }
    return Array.from(m.entries())
      .map(([template, v]) => ({ template, ...v, cost: v.sent * costPerMsg }))
      .sort((a, b) => b.sent - a.sent);
  }, [rows, costPerMsg]);

  const byPhone = useMemo(() => {
    const m = new Map<string, { phone: string; total: number; successful: number; failed: number; last_at: string; last_template: string | null; templates: Set<string> }>();
    for (const r of rows) {
      if (!m.has(r.phone)) m.set(r.phone, { phone: r.phone, total: 0, successful: 0, failed: 0, last_at: r.created_at, last_template: r.template_name, templates: new Set() });
      const o = m.get(r.phone)!;
      o.total++;
      if (successStatuses.has((r.status || '').toLowerCase())) o.successful++;
      if ((r.status || '').toLowerCase() === 'failed') o.failed++;
      if (r.template_name) o.templates.add(r.template_name);
      if (new Date(r.created_at) > new Date(o.last_at)) {
        o.last_at = r.created_at;
        o.last_template = r.template_name;
      }
    }
    return Array.from(m.values())
      .map(v => ({ ...v, distinct_templates: v.templates.size, cost: v.successful * costPerMsg }))
      .sort((a, b) => b.total - a.total);
  }, [rows, costPerMsg]);

  const exportCsv = () => {
    const header = ['Phone', 'Customer', 'Total Sent', 'Successful', 'Failed', 'Distinct Templates', 'Last Template', 'Last Sent At', 'Cost (USD)'];
    const lines = byPhone.map(r => [
      r.phone,
      (nameMap[r.phone] || '').replace(/,/g, ' '),
      r.total, r.successful, r.failed, r.distinct_templates,
      r.last_template || '', r.last_at, r.cost.toFixed(4),
    ].join(','));
    const csv = [header.join(','), ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `wa_marketing_${from}_to_${to}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="font-heading text-2xl md:text-3xl font-bold uppercase tracking-wider text-foreground">WhatsApp Marketing Report</h1>
          <p className="font-body text-sm text-muted-foreground mt-1">
            Every template (marketing) message we sent — successful count, cost in USD, and per-number history across all channels (Bulk, Chat, Leads, Imported).
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load} className="gap-2">
          <RefreshCw className="w-4 h-4" /> Refresh
        </Button>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Filters & Cost Rate</CardTitle></CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 items-end">
            <div>
              <Label>From</Label>
              <Input type="date" value={from} onChange={e => setFrom(e.target.value)} />
            </div>
            <div>
              <Label>To</Label>
              <Input type="date" value={to} onChange={e => setTo(e.target.value)} />
            </div>
            <div>
              <Label>Cost / Message (USD)</Label>
              <Input type="number" step="0.0001" value={costPerMsg}
                onChange={e => saveCost(parseFloat(e.target.value) || 0)} />
              <p className="text-[11px] text-muted-foreground mt-1">Default ≈ $0.0573 (Meta KW marketing).</p>
            </div>
            <Button onClick={load} className="gap-2">Apply</Button>
            <Button variant="outline" onClick={exportCsv} className="gap-2">
              <Download className="w-4 h-4" /> Export CSV
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <StatCard icon={<Send className="w-4 h-4" />} label="Total Attempts" value={stats.totalAttempts.toString()} />
        <StatCard icon={<CheckCircle2 className="w-4 h-4 text-green-600" />} label="Successful" value={stats.successful.toString()} valueClass="text-green-600" />
        <StatCard icon={<XCircle className="w-4 h-4 text-red-600" />} label="Failed" value={stats.failed.toString()} valueClass="text-red-600" />
        <StatCard icon={<Users className="w-4 h-4" />} label="Unique Numbers" value={stats.uniqueNumbers.toString()} />
        <StatCard icon={<DollarSign className="w-4 h-4 text-amber-600" />} label="Estimated Bill (USD)" value={`$${stats.billUsd.toFixed(2)}`} valueClass="text-amber-700" />
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">By Template</CardTitle></CardHeader>
        <CardContent>
          <Table>
            <TableHeader><TableRow>
              <TableHead>Template</TableHead>
              <TableHead className="text-right">Successful</TableHead>
              <TableHead className="text-right">Failed</TableHead>
              <TableHead className="text-right">Cost (USD)</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {byTemplate.length === 0 && (
                <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground">No marketing messages in range</TableCell></TableRow>
              )}
              {byTemplate.map(r => (
                <TableRow key={r.template}>
                  <TableCell className="font-mono text-xs">{r.template}</TableCell>
                  <TableCell className="text-right font-semibold text-green-700">{r.sent}</TableCell>
                  <TableCell className="text-right text-red-600">{r.failed}</TableCell>
                  <TableCell className="text-right font-semibold">${r.cost.toFixed(2)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">By Number — every recipient who received a marketing message</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="max-h-[600px] overflow-y-auto">
            <Table>
              <TableHeader><TableRow>
                <TableHead>Phone</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead className="text-right">Total Sent</TableHead>
                <TableHead className="text-right">Successful</TableHead>
                <TableHead className="text-right">Failed</TableHead>
                <TableHead className="text-right">Templates</TableHead>
                <TableHead>Last Template</TableHead>
                <TableHead>Last Sent</TableHead>
                <TableHead className="text-right">Cost (USD)</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {loading && (
                  <TableRow><TableCell colSpan={9} className="text-center text-muted-foreground">Loading…</TableCell></TableRow>
                )}
                {!loading && byPhone.length === 0 && (
                  <TableRow><TableCell colSpan={9} className="text-center text-muted-foreground">No data</TableCell></TableRow>
                )}
                {byPhone.map(r => (
                  <TableRow key={r.phone}>
                    <TableCell className="font-mono text-xs">+{r.phone}</TableCell>
                    <TableCell className="text-sm">{nameMap[r.phone] || '—'}</TableCell>
                    <TableCell className="text-right font-bold">{r.total}</TableCell>
                    <TableCell className="text-right text-green-700">{r.successful}</TableCell>
                    <TableCell className="text-right text-red-600">{r.failed}</TableCell>
                    <TableCell className="text-right">{r.distinct_templates}</TableCell>
                    <TableCell className="font-mono text-[11px]">{r.last_template || '—'}</TableCell>
                    <TableCell className="text-xs">{new Date(r.last_at).toLocaleString()}</TableCell>
                    <TableCell className="text-right">${r.cost.toFixed(3)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <p className="text-[11px] text-muted-foreground mt-3">
            * "Marketing message" = any template message (template_name set) sent outbound from Bulk WhatsApp, WhatsApp Leads, Imported Customers, or Chat. Successful = Meta accepted/delivered/read. Cost = Successful × your rate.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function StatCard({ icon, label, value, valueClass }: { icon: React.ReactNode; label: string; value: string; valueClass?: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">{icon}{label}</div>
        <div className={`text-2xl font-bold mt-1 ${valueClass || ''}`}>{value}</div>
      </CardContent>
    </Card>
  );
}

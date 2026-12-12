import { useState, useMemo } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAdvertisingCosts } from '@/hooks/useAdvertisingCosts';
import { useOrders } from '@/hooks/useDatabase';
import { useAdminAuth } from '@/hooks/useAdminAuth';
import { advertisingSummary, kuwaitToday, parseKdAmount } from '@/lib/advertising-cost';
import { logActivity } from '@/lib/activity-log';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { toast } from 'sonner';
import { Plus, Save, Megaphone, ChevronLeft, ChevronRight } from 'lucide-react';

export default function MarketingCostPage() {
  const qc = useQueryClient();
  const { user, isAdmin } = useAdminAuth();
  const { data: entries = [], isLoading, isError } = useAdvertisingCosts();
  const { data: orders = [], isLoading: ordersLoading } = useOrders();
  const [date, setDate] = useState(kuwaitToday);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [openingAmount, setOpeningAmount] = useState('');
  const [page, setPage] = useState(1);
  const summary = advertisingSummary(entries, orders);
  const opening = entries.find(entry => entry.kind === 'opening');
  const totalPages = Math.max(1, Math.ceil(entries.length / 30));
  const currentPage = Math.min(page, totalPages);
  const visibleEntries = entries.slice((currentPage - 1) * 30, currentPage * 30);
  const money = (value: number | null, needsOrders = false) => isLoading || (needsOrders && ordersLoading) ? 'Loading…' : isError ? 'Unavailable' : value === null ? 'Opening balance needed' : `${value.toFixed(3)} KD`;

  const saved = () => qc.invalidateQueries({ queryKey: ['advertising-costs'] });
  const add = useMutation({
    mutationFn: async () => {
      if (!isAdmin || !user) throw new Error('Admin access required');
      const kd = parseKdAmount(amount);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > kuwaitToday()) throw new Error('Choose a valid date up to today');
      const { data, error } = await supabase.from('advertising_cost_entries').insert({ entry_date: date, amount_kwd: kd, note: note.trim() || null, created_by: user.id }).select('id').single();
      if (error) throw error;
      logActivity({ action: 'advertising_cost.add', entity_type: 'advertising_cost', entity_id: data.id, description: `Added ${kd.toFixed(3)} KD ad cost on ${date}`, details: { amount_kwd: kd, entry_date: date } });
    },
    onSuccess: () => { toast.success('Ad cost added'); setAmount(''); setNote(''); setPage(1); saved(); },
    onError: (error: Error) => toast.error(error.message),
  });
  const confirmOpening = useMutation({
    mutationFn: async () => {
      if (!isAdmin || !opening) throw new Error('Admin access required');
      const kd = parseKdAmount(openingAmount, true);
      const { data, error } = await supabase.from('advertising_cost_entries').update({ amount_kwd: kd, note: 'Previous total confirmed in KD' }).eq('id', opening.id).is('amount_kwd', null).select('id').single();
      if (error) throw error;
      logActivity({ action: 'advertising_cost.opening', entity_type: 'advertising_cost', entity_id: data.id, description: `Confirmed previous advertising total: ${kd.toFixed(3)} KD`, details: { amount_kwd: kd } });
    },
    onSuccess: () => { toast.success('Previous total saved in KD'); saved(); },
    onError: (error: Error) => toast.error(error.message),
  });

  const monthlyRows = useMemo(() => {
    const map = new Map<string, { spend: number; pairs: number; orders: number; revenue: number }>();
    for (const entry of entries) {
      if (entry.kind !== 'expense') continue;
      const key = entry.entry_date.slice(0, 7);
      const row = map.get(key) || { spend: 0, pairs: 0, orders: 0, revenue: 0 };
      row.spend += Math.round(Number(entry.amount_kwd) * 1000);
      map.set(key, row);
    }
    for (const order of orders) {
      if (order.status === 'cancelled') continue;
      const key = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuwait', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(order.created_at)).slice(0, 7);
      const row = map.get(key);
      if (!row) continue;
      row.orders++;
      row.revenue += Number(order.total);
      row.pairs += Array.isArray(order.items) ? order.items.reduce<number>((sum, item) => sum + (Number((item as { quantity?: number })?.quantity) || 0), 0) : 0;
    }
    return [...map.entries()].sort(([a], [b]) => b.localeCompare(a)).map(([month, row]) => ({ month, ...row, spend: row.spend / 1000 }));
  }, [entries, orders]);

  return (
    <div className="space-y-8">
      <header>
        <h1 className="font-heading text-3xl font-bold uppercase text-foreground">Ad Cost</h1>
        <p className="font-body text-sm text-muted-foreground mt-1">Advertising spend · KD</p>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: 'Total Ad Cost', value: summary.totalKd, detail: summary.pendingOpening ? `${summary.recordedKd.toFixed(3)} KD new additions` : 'All-time spend', needsOrders: false },
          { label: 'Cost / Pair', value: summary.perPair, detail: ordersLoading ? 'Loading lifetime pairs…' : `${summary.pairs} pairs · all-time, cancelled excluded`, needsOrders: true },
          { label: 'Cost / Order', value: summary.perOrder, detail: ordersLoading ? 'Loading lifetime orders…' : `${summary.orders} orders · all-time, cancelled excluded`, needsOrders: true },
        ].map(stat => <div key={stat.label} className="border border-border bg-card rounded-md p-5 min-w-0">
          <div className="flex items-center gap-2 text-muted-foreground font-body text-xs uppercase"><Megaphone className="h-4 w-4 shrink-0" />{stat.label}</div>
          <p className="font-heading text-2xl font-bold text-foreground mt-3 break-words">{money(stat.value, stat.needsOrders)}</p>
          <p className="font-body text-xs text-muted-foreground mt-2">{stat.detail}</p>
        </div>)}
      </div>

      {!isLoading && summary.pendingOpening && <section className="border-y border-border py-5 space-y-3">
        <h2 className="font-heading text-xl text-foreground">Previous Ad Cost</h2>
        <p className="font-body text-sm text-muted-foreground">Confirm your previous total in KD. New additions remain separate until this amount is confirmed.</p>
        {isAdmin ? <form className="flex items-end gap-3 flex-wrap" onSubmit={event => { event.preventDefault(); if (window.confirm('Save this as the previous total ad cost in KD?')) confirmOpening.mutate(); }}>
          <div><Label htmlFor="opening-kd">Previous total (KD)</Label><Input id="opening-kd" type="number" min="0" step="0.001" value={openingAmount} onChange={event => setOpeningAmount(event.target.value)} required /></div>
          <Button type="submit" disabled={confirmOpening.isPending || !openingAmount}><Save className="h-4 w-4 mr-2" />Confirm previous total</Button>
        </form> : <p className="text-sm text-muted-foreground">Awaiting admin confirmation.</p>}
      </section>}

      {isAdmin && <section className="space-y-4">
        <h2 className="font-heading text-xl font-bold text-foreground">Add Ad Cost</h2>
        <form className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_2fr_auto] gap-3 items-end" onSubmit={event => { event.preventDefault(); add.mutate(); }}>
          <div><Label htmlFor="ad-date">Date</Label><Input id="ad-date" type="date" value={date} max={kuwaitToday()} onChange={event => setDate(event.target.value)} required /></div>
          <div><Label htmlFor="ad-amount">Amount (KD)</Label><Input id="ad-amount" type="number" min="0.001" step="0.001" value={amount} onChange={event => setAmount(event.target.value)} required /></div>
          <div><Label htmlFor="ad-note">Note</Label><Input id="ad-note" value={note} onChange={event => setNote(event.target.value)} placeholder="Campaign or payment reference" /></div>
          <Button type="submit" disabled={add.isPending || !amount}><Plus className="h-4 w-4 mr-2" />Add cost</Button>
        </form>
      </section>}

      <section className="space-y-4 border-t border-border pt-6">
        <h2 className="font-heading text-xl font-bold text-foreground">Addition History</h2>
        {isError ? <p className="text-destructive">Unable to load ad costs. Please refresh.</p> : <Table>
          <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Amount (KD)</TableHead><TableHead>Note</TableHead><TableHead>Recorded at (Kuwait)</TableHead></TableRow></TableHeader>
          <TableBody>
            {visibleEntries.map(entry => <TableRow key={entry.id}>
              <TableCell className="whitespace-nowrap">{entry.kind === 'opening' ? 'Previous total' : entry.entry_date}</TableCell>
              <TableCell className="font-semibold whitespace-nowrap">{entry.amount_kwd === null ? 'Awaiting KD confirmation' : `${Number(entry.amount_kwd).toFixed(3)} KD`}</TableCell>
              <TableCell>{entry.kind === 'opening' && entry.amount_kwd === null ? 'Previous total retained; KD amount needed' : entry.note || '—'}</TableCell>
              <TableCell className="whitespace-nowrap">{new Date(entry.created_at).toLocaleString('en-GB', { timeZone: 'Asia/Kuwait' })}</TableCell>
            </TableRow>)}
            {!visibleEntries.length && <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground">{isLoading ? 'Loading…' : 'No ad costs yet'}</TableCell></TableRow>}
          </TableBody>
        </Table>}
        {totalPages > 1 && <div className="flex items-center justify-end gap-3"><Button variant="outline" size="icon" aria-label="Previous history page" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft className="h-4 w-4" /></Button><span className="font-body text-sm">{currentPage} / {totalPages}</span><Button variant="outline" size="icon" aria-label="Next history page" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}><ChevronRight className="h-4 w-4" /></Button></div>}
      </section>

      <section className="space-y-4 border-t border-border pt-6">
        <h2 className="font-heading text-xl font-bold text-foreground">Monthly Report</h2>
        <Table><TableHeader><TableRow><TableHead>Month</TableHead><TableHead>New Ad Cost (KD)</TableHead><TableHead>Pairs</TableHead><TableHead>Orders</TableHead><TableHead>Revenue (KD)</TableHead><TableHead>Cost / Pair (KD)</TableHead><TableHead>Cost / Order (KD)</TableHead><TableHead>ROAS</TableHead></TableRow></TableHeader>
          <TableBody>{monthlyRows.map(row => <TableRow key={row.month}><TableCell>{row.month}</TableCell><TableCell>{row.spend.toFixed(3)} KD</TableCell><TableCell>{row.pairs}</TableCell><TableCell>{row.orders}</TableCell><TableCell>{row.revenue.toFixed(3)} KD</TableCell><TableCell>{(row.pairs ? row.spend / row.pairs : 0).toFixed(3)} KD</TableCell><TableCell>{(row.orders ? row.spend / row.orders : 0).toFixed(3)} KD</TableCell><TableCell>{(row.spend ? row.revenue / row.spend : 0).toFixed(2)}x</TableCell></TableRow>)}
          {!monthlyRows.length && <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground">No dated additions yet</TableCell></TableRow>}
          </TableBody></Table>
      </section>
    </div>
  );
}

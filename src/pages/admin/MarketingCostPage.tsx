import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { toast } from 'sonner';
import { Trash2, Plus } from 'lucide-react';

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

export default function MarketingCostPage() {
  const qc = useQueryClient();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');

  const { data: costs = [] } = useQuery({
    queryKey: ['marketing-costs'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('monthly_marketing_costs')
        .select('*')
        .order('year', { ascending: false })
        .order('month', { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const { data: orders = [] } = useQuery({
    queryKey: ['orders-for-marketing'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('orders')
        .select('items, status, created_at, total');
      if (error) throw error;
      return data as Array<{ items: any; status: string; created_at: string; total: number }>;
    },
  });

  // Pairs sold per month (YYYY-MM) excluding cancelled
  const pairsByMonth = useMemo(() => {
    const map: Record<string, { pairs: number; revenue: number; orders: number }> = {};
    for (const o of orders) {
      if (o.status === 'cancelled') continue;
      const d = new Date(o.created_at);
      const key = `${d.getFullYear()}-${d.getMonth() + 1}`;
      const items = Array.isArray(o.items) ? o.items : [];
      const pairs = items.reduce((s: number, it: any) => s + (Number(it?.quantity) || 0), 0);
      if (!map[key]) map[key] = { pairs: 0, revenue: 0, orders: 0 };
      map[key].pairs += pairs;
      map[key].revenue += Number(o.total) || 0;
      map[key].orders += 1;
    }
    return map;
  }, [orders]);

  const upsert = useMutation({
    mutationFn: async () => {
      const amt = parseFloat(amount);
      if (!amt || amt < 0) throw new Error('Enter a valid amount');
      const { error } = await supabase
        .from('monthly_marketing_costs')
        .upsert({ year, month, amount: amt, note: note || null }, { onConflict: 'year,month' });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Marketing cost saved');
      setAmount(''); setNote('');
      qc.invalidateQueries({ queryKey: ['marketing-costs'] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('monthly_marketing_costs').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Deleted');
      qc.invalidateQueries({ queryKey: ['marketing-costs'] });
    },
  });

  const rows = costs.map(c => {
    const key = `${c.year}-${c.month}`;
    const stats = pairsByMonth[key] || { pairs: 0, revenue: 0, orders: 0 };
    const cpp = stats.pairs > 0 ? c.amount / stats.pairs : 0;
    const cpo = stats.orders > 0 ? c.amount / stats.orders : 0;
    const roas = c.amount > 0 ? stats.revenue / c.amount : 0;
    return { ...c, ...stats, cpp, cpo, roas };
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-heading">Marketing Cost per Pair</h1>
        <p className="text-muted-foreground">Track monthly ad spend (USD) and per-pair / per-order cost.</p>
      </div>

      <Card>
        <CardHeader><CardTitle>Add / Update Monthly Spend</CardTitle></CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
            <div>
              <Label>Year</Label>
              <Input type="number" value={year} onChange={e => setYear(parseInt(e.target.value) || now.getFullYear())} />
            </div>
            <div>
              <Label>Month</Label>
              <select className="flex h-10 w-full rounded-md border bg-background px-3 text-sm" value={month} onChange={e => setMonth(parseInt(e.target.value))}>
                {MONTHS.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
              </select>
            </div>
            <div>
              <Label>Total Ad Spend (USD)</Label>
              <Input type="number" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} placeholder="e.g. 250" />
            </div>
            <div className="md:col-span-1">
              <Label>Note</Label>
              <Input value={note} onChange={e => setNote(e.target.value)} placeholder="optional" />
            </div>
            <Button onClick={() => upsert.mutate()} disabled={upsert.isPending}>
              <Plus className="w-4 h-4 mr-1" /> Save
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Monthly Report</CardTitle></CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Month</TableHead>
                <TableHead>Ad Spend (USD)</TableHead>
                <TableHead>Pairs Sold</TableHead>
                <TableHead>Orders</TableHead>
                <TableHead>Revenue</TableHead>
                <TableHead className="text-green-700 font-bold">Cost / Pair</TableHead>
                <TableHead>Cost / Order</TableHead>
                <TableHead>ROAS</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && (
                <TableRow><TableCell colSpan={9} className="text-center text-muted-foreground">No data yet</TableCell></TableRow>
              )}
              {rows.map(r => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">{MONTHS[r.month - 1]} {r.year}</TableCell>
                  <TableCell>{Number(r.amount).toFixed(3)}</TableCell>
                  <TableCell>{r.pairs}</TableCell>
                  <TableCell>{r.orders}</TableCell>
                  <TableCell>{r.revenue.toFixed(3)}</TableCell>
                  <TableCell className="font-bold text-green-700">{r.cpp.toFixed(3)}</TableCell>
                  <TableCell>{r.cpo.toFixed(3)}</TableCell>
                  <TableCell className={r.roas >= 1 ? 'text-green-600' : 'text-red-600'}>{r.roas.toFixed(2)}x</TableCell>
                  <TableCell>
                    <Button size="icon" variant="ghost" onClick={() => remove.mutate(r.id)}>
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className="text-xs text-muted-foreground mt-3">
            * Ad Spend is stored/tracked in USD. Pairs Sold = sum of item quantity in all non-cancelled orders for that month.
            * Cost/Pair = Ad Spend ÷ Pairs Sold. ROAS = Revenue ÷ Ad Spend.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

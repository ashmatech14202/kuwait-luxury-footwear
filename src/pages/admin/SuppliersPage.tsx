import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import { Plus, Trash2, Eye, ArrowLeft, Pencil } from 'lucide-react';

type Supplier = { id: string; name: string; phone: string | null; company: string | null; address: string | null; note: string | null; is_active: boolean };
type Bill = { id: string; supplier_id: string; bill_date: string; amount: number; reference: string | null; note: string | null };
type Payment = { id: string; supplier_id: string; payment_date: string; amount: number; method: string | null; reference: string | null; note: string | null };

export default function SuppliersPage() {
  const qc = useQueryClient();
  const [selected, setSelected] = useState<Supplier | null>(null);
  const [supDialog, setSupDialog] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [form, setForm] = useState({ name: '', phone: '', company: '', address: '', note: '' });

  const { data: suppliers = [] } = useQuery({
    queryKey: ['suppliers'],
    queryFn: async () => {
      const { data, error } = await supabase.from('suppliers').select('*').order('name');
      if (error) throw error;
      return data as Supplier[];
    },
  });

  const { data: bills = [] } = useQuery({
    queryKey: ['supplier-bills'],
    queryFn: async () => {
      const { data, error } = await supabase.from('supplier_bills').select('*');
      if (error) throw error;
      return data as Bill[];
    },
  });

  const { data: payments = [] } = useQuery({
    queryKey: ['supplier-payments'],
    queryFn: async () => {
      const { data, error } = await supabase.from('supplier_payments').select('*');
      if (error) throw error;
      return data as Payment[];
    },
  });

  const totals = useMemo(() => {
    const m: Record<string, { billed: number; paid: number }> = {};
    for (const s of suppliers) m[s.id] = { billed: 0, paid: 0 };
    for (const b of bills) if (m[b.supplier_id]) m[b.supplier_id].billed += Number(b.amount);
    for (const p of payments) if (m[p.supplier_id]) m[p.supplier_id].paid += Number(p.amount);
    return m;
  }, [suppliers, bills, payments]);

  const grand = useMemo(() => {
    const billed = bills.reduce((s, b) => s + Number(b.amount), 0);
    const paid = payments.reduce((s, p) => s + Number(p.amount), 0);
    return { billed, paid, due: billed - paid };
  }, [bills, payments]);

  const saveSupplier = useMutation({
    mutationFn: async () => {
      if (!form.name.trim()) throw new Error('Name required');
      const payload = {
        name: form.name.trim(),
        phone: form.phone || null,
        company: form.company || null,
        address: form.address || null,
        note: form.note || null,
      };
      if (editing) {
        const { error } = await supabase.from('suppliers').update(payload).eq('id', editing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('suppliers').insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      toast.success('Saved');
      setSupDialog(false); setEditing(null);
      setForm({ name: '', phone: '', company: '', address: '', note: '' });
      qc.invalidateQueries({ queryKey: ['suppliers'] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const deleteSupplier = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('suppliers').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Deleted');
      qc.invalidateQueries({ queryKey: ['suppliers'] });
      qc.invalidateQueries({ queryKey: ['supplier-bills'] });
      qc.invalidateQueries({ queryKey: ['supplier-payments'] });
    },
  });

  const openEdit = (s: Supplier) => {
    setEditing(s);
    setForm({ name: s.name, phone: s.phone || '', company: s.company || '', address: s.address || '', note: s.note || '' });
    setSupDialog(true);
  };

  if (selected) {
    return <SupplierLedger supplier={selected} onBack={() => setSelected(null)} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-3xl font-heading">Suppliers</h1>
          <p className="text-muted-foreground">Track what you owe each supplier.</p>
        </div>
        <Dialog open={supDialog} onOpenChange={(o) => { setSupDialog(o); if (!o) { setEditing(null); setForm({ name: '', phone: '', company: '', address: '', note: '' }); } }}>
          <DialogTrigger asChild><Button><Plus className="w-4 h-4 mr-1" /> Add Supplier</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>{editing ? 'Edit' : 'Add'} Supplier</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div><Label>Name *</Label><Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></div>
              <div><Label>Phone</Label><Input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} /></div>
              <div><Label>Company</Label><Input value={form.company} onChange={e => setForm({ ...form, company: e.target.value })} /></div>
              <div><Label>Address</Label><Input value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} /></div>
              <div><Label>Note</Label><Textarea value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} /></div>
              <Button onClick={() => saveSupplier.mutate()} disabled={saveSupplier.isPending} className="w-full">Save</Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card><CardHeader><CardTitle className="text-sm">Total Billed</CardTitle></CardHeader><CardContent className="text-2xl font-bold">{grand.billed.toFixed(3)} KWD</CardContent></Card>
        <Card><CardHeader><CardTitle className="text-sm">Total Paid</CardTitle></CardHeader><CardContent className="text-2xl font-bold text-green-600">{grand.paid.toFixed(3)} KWD</CardContent></Card>
        <Card><CardHeader><CardTitle className="text-sm">Total Due</CardTitle></CardHeader><CardContent className={`text-2xl font-bold ${grand.due > 0 ? 'text-red-600' : 'text-green-600'}`}>{grand.due.toFixed(3)} KWD</CardContent></Card>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Company</TableHead>
                <TableHead>Billed</TableHead>
                <TableHead>Paid</TableHead>
                <TableHead>Due</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {suppliers.length === 0 && <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-6">No suppliers yet</TableCell></TableRow>}
              {suppliers.map(s => {
                const t = totals[s.id] || { billed: 0, paid: 0 };
                const due = t.billed - t.paid;
                return (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">{s.name}</TableCell>
                    <TableCell>{s.phone || '-'}</TableCell>
                    <TableCell>{s.company || '-'}</TableCell>
                    <TableCell>{t.billed.toFixed(3)}</TableCell>
                    <TableCell className="text-green-600">{t.paid.toFixed(3)}</TableCell>
                    <TableCell className={due > 0 ? 'text-red-600 font-bold' : 'text-green-600 font-bold'}>{due.toFixed(3)}</TableCell>
                    <TableCell className="flex gap-1">
                      <Button size="icon" variant="ghost" onClick={() => setSelected(s)}><Eye className="w-4 h-4" /></Button>
                      <Button size="icon" variant="ghost" onClick={() => openEdit(s)}><Pencil className="w-4 h-4" /></Button>
                      <Button size="icon" variant="ghost" onClick={() => { if (confirm('Delete supplier and all their bills/payments?')) deleteSupplier.mutate(s.id); }}><Trash2 className="w-4 h-4 text-destructive" /></Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function SupplierLedger({ supplier, onBack }: { supplier: Supplier; onBack: () => void }) {
  const qc = useQueryClient();
  const today = new Date().toISOString().slice(0, 10);
  const [bill, setBill] = useState({ bill_date: today, amount: '', reference: '', note: '' });
  const [pay, setPay] = useState({ payment_date: today, amount: '', method: 'cash', reference: '', note: '' });

  const { data: bills = [] } = useQuery({
    queryKey: ['supplier-bills', supplier.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('supplier_bills').select('*').eq('supplier_id', supplier.id).order('bill_date', { ascending: false });
      if (error) throw error;
      return data as Bill[];
    },
  });

  const { data: payments = [] } = useQuery({
    queryKey: ['supplier-payments', supplier.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('supplier_payments').select('*').eq('supplier_id', supplier.id).order('payment_date', { ascending: false });
      if (error) throw error;
      return data as Payment[];
    },
  });

  const billed = bills.reduce((s, b) => s + Number(b.amount), 0);
  const paid = payments.reduce((s, p) => s + Number(p.amount), 0);
  const due = billed - paid;

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['supplier-bills'] });
    qc.invalidateQueries({ queryKey: ['supplier-payments'] });
  };

  const addBill = useMutation({
    mutationFn: async () => {
      const amt = parseFloat(bill.amount);
      if (!amt || amt <= 0) throw new Error('Enter amount');
      const { error } = await supabase.from('supplier_bills').insert({
        supplier_id: supplier.id, bill_date: bill.bill_date, amount: amt,
        reference: bill.reference || null, note: bill.note || null,
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success('Bill added'); setBill({ bill_date: today, amount: '', reference: '', note: '' }); invalidate(); },
    onError: (e: any) => toast.error(e.message),
  });

  const addPayment = useMutation({
    mutationFn: async () => {
      const amt = parseFloat(pay.amount);
      if (!amt || amt <= 0) throw new Error('Enter amount');
      const { error } = await supabase.from('supplier_payments').insert({
        supplier_id: supplier.id, payment_date: pay.payment_date, amount: amt,
        method: pay.method || null, reference: pay.reference || null, note: pay.note || null,
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success('Payment recorded'); setPay({ payment_date: today, amount: '', method: 'cash', reference: '', note: '' }); invalidate(); },
    onError: (e: any) => toast.error(e.message),
  });

  const delBill = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from('supplier_bills').delete().eq('id', id); if (error) throw error; },
    onSuccess: invalidate,
  });
  const delPay = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from('supplier_payments').delete().eq('id', id); if (error) throw error; },
    onSuccess: invalidate,
  });

  // Combined ledger (chronological)
  const ledger = useMemo(() => {
    const entries: Array<{ id: string; type: 'bill' | 'payment'; date: string; amount: number; note: string }> = [];
    for (const b of bills) entries.push({ id: 'b' + b.id, type: 'bill', date: b.bill_date, amount: Number(b.amount), note: [b.reference, b.note].filter(Boolean).join(' • ') });
    for (const p of payments) entries.push({ id: 'p' + p.id, type: 'payment', date: p.payment_date, amount: Number(p.amount), note: [p.method, p.reference, p.note].filter(Boolean).join(' • ') });
    entries.sort((a, b) => a.date.localeCompare(b.date));
    let bal = 0;
    return entries.map(e => { bal += e.type === 'bill' ? e.amount : -e.amount; return { ...e, balance: bal }; }).reverse();
  }, [bills, payments]);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={onBack}><ArrowLeft className="w-4 h-4 mr-1" /> Back</Button>
        <div>
          <h1 className="text-2xl font-heading">{supplier.name}</h1>
          <p className="text-sm text-muted-foreground">{supplier.company} {supplier.phone && `• ${supplier.phone}`}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card><CardHeader><CardTitle className="text-sm">Billed</CardTitle></CardHeader><CardContent className="text-2xl font-bold">{billed.toFixed(3)}</CardContent></Card>
        <Card><CardHeader><CardTitle className="text-sm">Paid</CardTitle></CardHeader><CardContent className="text-2xl font-bold text-green-600">{paid.toFixed(3)}</CardContent></Card>
        <Card><CardHeader><CardTitle className="text-sm">Due</CardTitle></CardHeader><CardContent className={`text-2xl font-bold ${due > 0 ? 'text-red-600' : 'text-green-600'}`}>{due.toFixed(3)}</CardContent></Card>
      </div>

      <Tabs defaultValue="add">
        <TabsList>
          <TabsTrigger value="add">Add Entry</TabsTrigger>
          <TabsTrigger value="ledger">Ledger</TabsTrigger>
          <TabsTrigger value="bills">Bills ({bills.length})</TabsTrigger>
          <TabsTrigger value="payments">Payments ({payments.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="add" className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card>
              <CardHeader><CardTitle className="text-base">➕ Add Bill (what supplier billed you)</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <div><Label>Date</Label><Input type="date" value={bill.bill_date} onChange={e => setBill({ ...bill, bill_date: e.target.value })} /></div>
                <div><Label>Amount (KWD)</Label><Input type="number" step="0.001" value={bill.amount} onChange={e => setBill({ ...bill, amount: e.target.value })} /></div>
                <div><Label>Reference / Invoice #</Label><Input value={bill.reference} onChange={e => setBill({ ...bill, reference: e.target.value })} /></div>
                <div><Label>Note</Label><Input value={bill.note} onChange={e => setBill({ ...bill, note: e.target.value })} /></div>
                <Button onClick={() => addBill.mutate()} disabled={addBill.isPending} className="w-full">Save Bill</Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle className="text-base">💵 Record Payment (what you paid)</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <div><Label>Date</Label><Input type="date" value={pay.payment_date} onChange={e => setPay({ ...pay, payment_date: e.target.value })} /></div>
                <div><Label>Amount (KWD)</Label><Input type="number" step="0.001" value={pay.amount} onChange={e => setPay({ ...pay, amount: e.target.value })} /></div>
                <div>
                  <Label>Method</Label>
                  <select className="flex h-10 w-full rounded-md border bg-background px-3 text-sm" value={pay.method} onChange={e => setPay({ ...pay, method: e.target.value })}>
                    <option value="cash">Cash</option>
                    <option value="bank">Bank Transfer</option>
                    <option value="knet">KNET</option>
                    <option value="cheque">Cheque</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div><Label>Reference</Label><Input value={pay.reference} onChange={e => setPay({ ...pay, reference: e.target.value })} /></div>
                <div><Label>Note</Label><Input value={pay.note} onChange={e => setPay({ ...pay, note: e.target.value })} /></div>
                <Button onClick={() => addPayment.mutate()} disabled={addPayment.isPending} className="w-full">Save Payment</Button>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="ledger">
          <Card><CardContent className="p-0">
            <Table>
              <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Type</TableHead><TableHead>Amount</TableHead><TableHead>Balance Due</TableHead><TableHead>Note</TableHead></TableRow></TableHeader>
              <TableBody>
                {ledger.length === 0 && <TableRow><TableCell colSpan={5} className="text-center py-6 text-muted-foreground">No entries</TableCell></TableRow>}
                {ledger.map(e => (
                  <TableRow key={e.id}>
                    <TableCell>{e.date}</TableCell>
                    <TableCell><span className={e.type === 'bill' ? 'text-red-600 font-medium' : 'text-green-600 font-medium'}>{e.type === 'bill' ? 'Bill (+)' : 'Payment (-)'}</span></TableCell>
                    <TableCell>{e.amount.toFixed(3)}</TableCell>
                    <TableCell className="font-bold">{e.balance.toFixed(3)}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{e.note}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="bills">
          <Card><CardContent className="p-0">
            <Table>
              <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Amount</TableHead><TableHead>Reference</TableHead><TableHead>Note</TableHead><TableHead></TableHead></TableRow></TableHeader>
              <TableBody>
                {bills.map(b => (
                  <TableRow key={b.id}>
                    <TableCell>{b.bill_date}</TableCell>
                    <TableCell>{Number(b.amount).toFixed(3)}</TableCell>
                    <TableCell>{b.reference || '-'}</TableCell>
                    <TableCell>{b.note || '-'}</TableCell>
                    <TableCell><Button size="icon" variant="ghost" onClick={() => delBill.mutate(b.id)}><Trash2 className="w-4 h-4 text-destructive" /></Button></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="payments">
          <Card><CardContent className="p-0">
            <Table>
              <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Amount</TableHead><TableHead>Method</TableHead><TableHead>Reference</TableHead><TableHead>Note</TableHead><TableHead></TableHead></TableRow></TableHeader>
              <TableBody>
                {payments.map(p => (
                  <TableRow key={p.id}>
                    <TableCell>{p.payment_date}</TableCell>
                    <TableCell>{Number(p.amount).toFixed(3)}</TableCell>
                    <TableCell>{p.method || '-'}</TableCell>
                    <TableCell>{p.reference || '-'}</TableCell>
                    <TableCell>{p.note || '-'}</TableCell>
                    <TableCell><Button size="icon" variant="ghost" onClick={() => delPay.mutate(p.id)}><Trash2 className="w-4 h-4 text-destructive" /></Button></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent></Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

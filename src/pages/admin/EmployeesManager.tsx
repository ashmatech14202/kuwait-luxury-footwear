import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { Loader2, Plus, Trash2, Save, Pencil, X, Users, Wallet, CheckCircle2, Clock, Play, Calendar } from 'lucide-react';
import { logActivity } from '@/lib/activity-log';

type Employee = {
  id: string;
  name: string;
  phone: string | null;
  role: string | null;
  monthly_salary: number;
  notes: string | null;
  is_active: boolean;
  created_at: string;
};

type SalaryPayment = {
  id: string;
  employee_id: string;
  period_month: string; // YYYY-MM-DD
  amount: number;
  bonus: number;
  deduction: number;
  net_amount: number;
  status: string;
  payment_method: string | null;
  paid_at: string | null;
  notes: string | null;
  created_at: string;
};

const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
const monthLabel = (key: string) => {
  const d = new Date(key);
  return d.toLocaleString('en-US', { month: 'long', year: 'numeric' });
};

const EmployeesManager = () => {
  const [items, setItems] = useState<Employee[]>([]);
  const [payments, setPayments] = useState<SalaryPayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', phone: '', role: '', monthly_salary: '', notes: '', is_active: true });
  const blank = { name: '', phone: '', role: '', monthly_salary: '', notes: '', is_active: true };

  const [selectedMonth, setSelectedMonth] = useState<string>(monthKey(new Date()));
  const [payDialog, setPayDialog] = useState<{ open: boolean; payment: SalaryPayment | null; employee: Employee | null }>({ open: false, payment: null, employee: null });
  const [payForm, setPayForm] = useState({ bonus: '0', deduction: '0', payment_method: 'Cash', notes: '' });

  const load = async () => {
    setLoading(true);
    const [emp, pay] = await Promise.all([
      supabase.from('employees' as any).select('*').order('created_at', { ascending: false }),
      supabase.from('salary_payments' as any).select('*').order('period_month', { ascending: false }),
    ]);
    if (emp.error) toast.error(emp.error.message);
    if (pay.error) toast.error(pay.error.message);
    setItems((emp.data as any) || []);
    setPayments((pay.data as any) || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const startEdit = (e: Employee) => {
    setEditing(e.id);
    setForm({
      name: e.name, phone: e.phone || '', role: e.role || '',
      monthly_salary: String(e.monthly_salary ?? ''), notes: e.notes || '', is_active: e.is_active,
    });
  };
  const cancelEdit = () => { setEditing(null); setForm(blank); };

  const save = async () => {
    if (!form.name.trim()) return toast.error('Name is required');
    const salary = parseFloat(form.monthly_salary || '0');
    if (isNaN(salary) || salary < 0) return toast.error('Enter a valid monthly salary');
    setBusy(true);
    const payload = {
      name: form.name.trim(),
      phone: form.phone.trim() || null,
      role: form.role.trim() || null,
      monthly_salary: salary,
      notes: form.notes.trim() || null,
      is_active: form.is_active,
    };
    if (editing) {
      const { error } = await supabase.from('employees' as any).update(payload).eq('id', editing);
      setBusy(false);
      if (error) return toast.error(error.message);
      toast.success('Employee updated');
      logActivity({ action: 'employee.update', entity_type: 'employee', entity_id: editing, description: `Updated employee: ${payload.name}` });
    } else {
      const { data, error } = await supabase.from('employees' as any).insert(payload).select().single();
      setBusy(false);
      if (error) return toast.error(error.message);
      toast.success('Employee added');
      logActivity({ action: 'employee.create', entity_type: 'employee', entity_id: (data as any)?.id, description: `Added employee: ${payload.name}` });
    }
    cancelEdit();
    load();
  };

  const remove = async (e: Employee) => {
    if (!confirm(`Delete employee "${e.name}"?`)) return;
    const { error } = await supabase.from('employees' as any).delete().eq('id', e.id);
    if (error) return toast.error(error.message);
    toast.success('Employee deleted');
    logActivity({ action: 'employee.delete', entity_type: 'employee', entity_id: e.id, description: `Deleted employee: ${e.name}` });
    load();
  };

  const activeItems = items.filter(i => i.is_active);
  const totalMonthly = activeItems.reduce((s, i) => s + (Number(i.monthly_salary) || 0), 0);

  // ===== Payouts =====
  const monthPayments = useMemo(
    () => payments.filter(p => p.period_month?.slice(0, 10) === selectedMonth),
    [payments, selectedMonth]
  );
  const paymentByEmployee = useMemo(() => {
    const m = new Map<string, SalaryPayment>();
    monthPayments.forEach(p => m.set(p.employee_id, p));
    return m;
  }, [monthPayments]);

  const paidThisMonth = monthPayments.filter(p => p.status === 'paid').reduce((s, p) => s + Number(p.net_amount), 0);
  const pendingCount = activeItems.filter(e => paymentByEmployee.get(e.id)?.status !== 'paid').length;

  const monthOptions = useMemo(() => {
    const out: string[] = [];
    const now = new Date();
    for (let i = 0; i < 12; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      out.push(monthKey(d));
    }
    return out;
  }, []);

  const generatePayroll = async () => {
    if (activeItems.length === 0) return toast.error('No active employees');
    setBusy(true);
    const existing = new Set(monthPayments.map(p => p.employee_id));
    const toCreate = activeItems.filter(e => !existing.has(e.id)).map(e => ({
      employee_id: e.id,
      period_month: selectedMonth,
      amount: Number(e.monthly_salary) || 0,
      bonus: 0,
      deduction: 0,
      net_amount: Number(e.monthly_salary) || 0,
      status: 'pending',
    }));
    if (toCreate.length === 0) {
      setBusy(false);
      return toast.info('Payroll already generated for this month');
    }
    const { error } = await supabase.from('salary_payments' as any).insert(toCreate);
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(`Generated ${toCreate.length} payment record(s)`);
    logActivity({ action: 'payroll.generate', entity_type: 'salary_payment', description: `Generated payroll for ${monthLabel(selectedMonth)} (${toCreate.length} employees)` });
    load();
  };

  const openPay = (employee: Employee, payment: SalaryPayment | null) => {
    setPayForm({
      bonus: String(payment?.bonus ?? 0),
      deduction: String(payment?.deduction ?? 0),
      payment_method: payment?.payment_method || 'Cash',
      notes: payment?.notes || '',
    });
    setPayDialog({ open: true, payment, employee });
  };

  const confirmPay = async () => {
    const { employee, payment } = payDialog;
    if (!employee) return;
    const bonus = parseFloat(payForm.bonus || '0') || 0;
    const deduction = parseFloat(payForm.deduction || '0') || 0;
    const base = Number(employee.monthly_salary) || 0;
    const net = base + bonus - deduction;
    setBusy(true);
    if (payment) {
      const { error } = await supabase.from('salary_payments' as any).update({
        bonus, deduction, net_amount: net,
        status: 'paid', paid_at: new Date().toISOString(),
        payment_method: payForm.payment_method || null,
        notes: payForm.notes || null,
      }).eq('id', payment.id);
      setBusy(false);
      if (error) return toast.error(error.message);
    } else {
      const { error } = await supabase.from('salary_payments' as any).insert({
        employee_id: employee.id, period_month: selectedMonth,
        amount: base, bonus, deduction, net_amount: net,
        status: 'paid', paid_at: new Date().toISOString(),
        payment_method: payForm.payment_method || null,
        notes: payForm.notes || null,
      });
      setBusy(false);
      if (error) return toast.error(error.message);
    }
    toast.success(`Paid ${employee.name} for ${monthLabel(selectedMonth)}`);
    logActivity({ action: 'salary.pay', entity_type: 'salary_payment', entity_id: employee.id, description: `Paid salary to ${employee.name} for ${monthLabel(selectedMonth)}: ${net.toFixed(3)} KWD` });
    setPayDialog({ open: false, payment: null, employee: null });
    load();
  };

  const revertPayment = async (p: SalaryPayment) => {
    if (!confirm('Mark this payment as pending again?')) return;
    const { error } = await supabase.from('salary_payments' as any).update({
      status: 'pending', paid_at: null,
    }).eq('id', p.id);
    if (error) return toast.error(error.message);
    toast.success('Payment reverted to pending');
    load();
  };

  const deletePayment = async (p: SalaryPayment) => {
    if (!confirm('Delete this salary payment record?')) return;
    const { error } = await supabase.from('salary_payments' as any).delete().eq('id', p.id);
    if (error) return toast.error(error.message);
    toast.success('Record deleted');
    load();
  };

  return (
    <div>
      <div className="mb-8">
        <h1 className="font-heading text-3xl font-bold uppercase tracking-wider text-foreground">Employees & Salary</h1>
        <p className="font-body text-sm text-muted-foreground mt-1">Manage employees and pay monthly salaries.</p>
      </div>

      <Tabs defaultValue="employees" className="w-full">
        <TabsList className="mb-6">
          <TabsTrigger value="employees">Employees</TabsTrigger>
          <TabsTrigger value="payouts">Monthly Payouts</TabsTrigger>
          <TabsTrigger value="history">Payment History</TabsTrigger>
        </TabsList>

        {/* ============ EMPLOYEES ============ */}
        <TabsContent value="employees">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
            <div className="bg-card border border-border rounded-lg p-4">
              <div className="flex items-center gap-2 text-muted-foreground"><Users className="w-4 h-4" /><span className="text-xs uppercase font-bold">Active</span></div>
              <p className="font-heading text-2xl font-bold mt-1">{activeItems.length}</p>
            </div>
            <div className="bg-card border border-border rounded-lg p-4">
              <div className="flex items-center gap-2 text-muted-foreground"><Users className="w-4 h-4" /><span className="text-xs uppercase font-bold">Total</span></div>
              <p className="font-heading text-2xl font-bold mt-1">{items.length}</p>
            </div>
            <div className="bg-card border border-border rounded-lg p-4">
              <div className="flex items-center gap-2 text-muted-foreground"><Wallet className="w-4 h-4" /><span className="text-xs uppercase font-bold">Monthly payroll</span></div>
              <p className="font-heading text-2xl font-bold mt-1">{totalMonthly.toFixed(3)} <span className="text-sm font-body text-muted-foreground">KWD</span></p>
            </div>
          </div>

          <div className="bg-card border border-border rounded-lg p-6 mb-6">
            <h2 className="font-heading text-lg font-bold uppercase text-foreground mb-4">
              {editing ? 'Edit employee' : 'Add new employee'}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Input placeholder="Name *" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
              <Input placeholder="Phone" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} />
              <Input placeholder="Role (e.g. Driver, Packer, Manager)" value={form.role} onChange={e => setForm({ ...form, role: e.target.value })} />
              <Input type="number" step="0.001" placeholder="Monthly salary (KWD)" value={form.monthly_salary} onChange={e => setForm({ ...form, monthly_salary: e.target.value })} />
              <Input className="md:col-span-2" placeholder="Notes (optional)" value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} />
            </div>
            <label className="flex items-center gap-2 mt-3 cursor-pointer">
              <Checkbox checked={form.is_active} onCheckedChange={(v) => setForm({ ...form, is_active: !!v })} />
              <span className="font-body text-sm">Active</span>
            </label>
            <div className="flex gap-2 mt-4">
              <Button onClick={save} disabled={busy} className="gap-2">
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : editing ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                {editing ? 'Save changes' : 'Add employee'}
              </Button>
              {editing && (
                <Button variant="outline" onClick={cancelEdit} className="gap-2"><X className="w-4 h-4" /> Cancel</Button>
              )}
            </div>
          </div>

          <div className="bg-card border border-border rounded-lg p-6">
            <h2 className="font-heading text-lg font-bold uppercase text-foreground mb-4">All employees</h2>
            {loading ? (
              <p className="text-center py-6 text-muted-foreground"><Loader2 className="w-5 h-5 animate-spin inline mr-2" /> Loading...</p>
            ) : items.length === 0 ? (
              <p className="text-center py-6 text-muted-foreground text-sm">No employees yet.</p>
            ) : (
              <div className="space-y-2">
                {items.map(e => (
                  <div key={e.id} className={`p-3 border rounded-md flex flex-wrap items-center justify-between gap-3 ${e.is_active ? 'border-border' : 'border-border bg-muted/30 opacity-70'}`}>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-body font-semibold text-foreground">{e.name}</p>
                        {e.role && <span className="px-2 py-0.5 bg-primary/10 text-primary text-xs rounded-full uppercase font-bold">{e.role}</span>}
                        {!e.is_active && <span className="px-2 py-0.5 bg-muted text-muted-foreground text-xs rounded-full uppercase font-bold">Inactive</span>}
                      </div>
                      <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground flex-wrap">
                        {e.phone && <span>📞 {e.phone}</span>}
                        <span>💰 {Number(e.monthly_salary).toFixed(3)} KWD / month</span>
                        {e.notes && <span className="truncate max-w-xs">📝 {e.notes}</span>}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" onClick={() => startEdit(e)} className="gap-1"><Pencil className="w-3.5 h-3.5" /> Edit</Button>
                      <Button size="sm" variant="outline" onClick={() => remove(e)} className="gap-1 text-destructive"><Trash2 className="w-3.5 h-3.5" /> Delete</Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </TabsContent>

        {/* ============ PAYOUTS ============ */}
        <TabsContent value="payouts">
          <div className="bg-card border border-border rounded-lg p-4 mb-4 flex flex-wrap items-center gap-3">
            <Calendar className="w-4 h-4 text-muted-foreground" />
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="h-10 px-3 rounded-md border border-input bg-background text-sm"
            >
              {monthOptions.map(m => <option key={m} value={m}>{monthLabel(m)}</option>)}
            </select>
            <Button onClick={generatePayroll} disabled={busy} className="gap-2 ml-auto">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              Generate payroll for {monthLabel(selectedMonth)}
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
            <div className="bg-card border border-border rounded-lg p-4">
              <div className="flex items-center gap-2 text-muted-foreground"><CheckCircle2 className="w-4 h-4" /><span className="text-xs uppercase font-bold">Paid this month</span></div>
              <p className="font-heading text-2xl font-bold mt-1">{paidThisMonth.toFixed(3)} <span className="text-sm font-body text-muted-foreground">KWD</span></p>
            </div>
            <div className="bg-card border border-border rounded-lg p-4">
              <div className="flex items-center gap-2 text-muted-foreground"><Clock className="w-4 h-4" /><span className="text-xs uppercase font-bold">Pending</span></div>
              <p className="font-heading text-2xl font-bold mt-1">{pendingCount}</p>
            </div>
            <div className="bg-card border border-border rounded-lg p-4">
              <div className="flex items-center gap-2 text-muted-foreground"><Wallet className="w-4 h-4" /><span className="text-xs uppercase font-bold">Total payroll</span></div>
              <p className="font-heading text-2xl font-bold mt-1">{totalMonthly.toFixed(3)} <span className="text-sm font-body text-muted-foreground">KWD</span></p>
            </div>
          </div>

          <div className="bg-card border border-border rounded-lg p-6">
            <h2 className="font-heading text-lg font-bold uppercase text-foreground mb-4">
              {monthLabel(selectedMonth)} payouts
            </h2>
            {loading ? (
              <p className="text-center py-6 text-muted-foreground"><Loader2 className="w-5 h-5 animate-spin inline mr-2" /> Loading...</p>
            ) : activeItems.length === 0 ? (
              <p className="text-center py-6 text-muted-foreground text-sm">No active employees.</p>
            ) : (
              <div className="space-y-2">
                {activeItems.map(e => {
                  const p = paymentByEmployee.get(e.id);
                  const paid = p?.status === 'paid';
                  return (
                    <div key={e.id} className="p-3 border border-border rounded-md flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-body font-semibold text-foreground">{e.name}</p>
                          {e.role && <span className="px-2 py-0.5 bg-muted text-muted-foreground text-xs rounded-full uppercase font-bold">{e.role}</span>}
                          {paid ? (
                            <span className="px-2 py-0.5 bg-green-100 text-green-700 text-xs rounded-full uppercase font-bold inline-flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> Paid</span>
                          ) : (
                            <span className="px-2 py-0.5 bg-yellow-100 text-yellow-800 text-xs rounded-full uppercase font-bold inline-flex items-center gap-1"><Clock className="w-3 h-3" /> Pending</span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground flex-wrap">
                          <span>Base: {Number(e.monthly_salary).toFixed(3)} KWD</span>
                          {p && (p.bonus > 0 || p.deduction > 0) && (
                            <>
                              {p.bonus > 0 && <span className="text-green-600">+ Bonus: {Number(p.bonus).toFixed(3)}</span>}
                              {p.deduction > 0 && <span className="text-red-600">− Deduction: {Number(p.deduction).toFixed(3)}</span>}
                              <span className="font-semibold text-foreground">= Net: {Number(p.net_amount).toFixed(3)} KWD</span>
                            </>
                          )}
                          {p?.paid_at && <span>Paid: {new Date(p.paid_at).toLocaleDateString()}</span>}
                          {p?.payment_method && <span>via {p.payment_method}</span>}
                        </div>
                      </div>
                      <div className="flex gap-2">
                        {paid ? (
                          <Button size="sm" variant="outline" onClick={() => revertPayment(p!)} className="gap-1"><X className="w-3.5 h-3.5" /> Revert</Button>
                        ) : (
                          <Button size="sm" onClick={() => openPay(e, p || null)} className="gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> Pay now</Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </TabsContent>

        {/* ============ HISTORY ============ */}
        <TabsContent value="history">
          <div className="bg-card border border-border rounded-lg p-6">
            <h2 className="font-heading text-lg font-bold uppercase text-foreground mb-4">All salary payment records</h2>
            {payments.length === 0 ? (
              <p className="text-center py-6 text-muted-foreground text-sm">No payment records yet.</p>
            ) : (
              <div className="space-y-2">
                {payments.map(p => {
                  const emp = items.find(i => i.id === p.employee_id);
                  return (
                    <div key={p.id} className="p-3 border border-border rounded-md flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-body font-semibold text-foreground">{emp?.name || 'Unknown employee'}</p>
                          <span className="text-xs text-muted-foreground">{monthLabel(p.period_month.slice(0, 10))}</span>
                          {p.status === 'paid' ? (
                            <span className="px-2 py-0.5 bg-green-100 text-green-700 text-xs rounded-full uppercase font-bold">Paid</span>
                          ) : (
                            <span className="px-2 py-0.5 bg-yellow-100 text-yellow-800 text-xs rounded-full uppercase font-bold">Pending</span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground flex-wrap">
                          <span>Net: <span className="font-semibold text-foreground">{Number(p.net_amount).toFixed(3)} KWD</span></span>
                          {p.bonus > 0 && <span className="text-green-600">+{Number(p.bonus).toFixed(3)} bonus</span>}
                          {p.deduction > 0 && <span className="text-red-600">−{Number(p.deduction).toFixed(3)} deduction</span>}
                          {p.payment_method && <span>via {p.payment_method}</span>}
                          {p.paid_at && <span>{new Date(p.paid_at).toLocaleString()}</span>}
                        </div>
                      </div>
                      <Button size="sm" variant="outline" onClick={() => deletePayment(p)} className="gap-1 text-destructive"><Trash2 className="w-3.5 h-3.5" /></Button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>

      {/* Pay dialog */}
      <Dialog open={payDialog.open} onOpenChange={(o) => !o && setPayDialog({ open: false, payment: null, employee: null })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pay salary — {payDialog.employee?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="text-sm text-muted-foreground">
              Period: <span className="font-semibold text-foreground">{monthLabel(selectedMonth)}</span>
              <br />
              Base salary: <span className="font-semibold text-foreground">{Number(payDialog.employee?.monthly_salary || 0).toFixed(3)} KWD</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold uppercase text-muted-foreground">Bonus (KWD)</label>
                <Input type="number" step="0.001" value={payForm.bonus} onChange={e => setPayForm({ ...payForm, bonus: e.target.value })} />
              </div>
              <div>
                <label className="text-xs font-bold uppercase text-muted-foreground">Deduction (KWD)</label>
                <Input type="number" step="0.001" value={payForm.deduction} onChange={e => setPayForm({ ...payForm, deduction: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="text-xs font-bold uppercase text-muted-foreground">Payment method</label>
              <select
                value={payForm.payment_method}
                onChange={(e) => setPayForm({ ...payForm, payment_method: e.target.value })}
                className="h-10 px-3 rounded-md border border-input bg-background text-sm w-full"
              >
                <option>Cash</option>
                <option>Bank Transfer</option>
                <option>K-Net</option>
                <option>Cheque</option>
                <option>Other</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold uppercase text-muted-foreground">Notes</label>
              <Input value={payForm.notes} onChange={e => setPayForm({ ...payForm, notes: e.target.value })} placeholder="Optional" />
            </div>
            <div className="bg-muted/40 p-3 rounded-md flex justify-between items-center">
              <span className="text-sm font-bold uppercase text-muted-foreground">Net to pay</span>
              <span className="font-heading text-xl font-bold text-foreground">
                {((Number(payDialog.employee?.monthly_salary || 0)) + (parseFloat(payForm.bonus) || 0) - (parseFloat(payForm.deduction) || 0)).toFixed(3)} KWD
              </span>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayDialog({ open: false, payment: null, employee: null })}>Cancel</Button>
            <Button onClick={confirmPay} disabled={busy} className="gap-2">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              Confirm payment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default EmployeesManager;

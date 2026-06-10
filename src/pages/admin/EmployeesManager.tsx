import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';
import { Loader2, Plus, Trash2, Save, Pencil, X, Users, Wallet } from 'lucide-react';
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

const EmployeesManager = () => {
  const [items, setItems] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', phone: '', role: '', monthly_salary: '', notes: '', is_active: true });
  const blank = { name: '', phone: '', role: '', monthly_salary: '', notes: '', is_active: true };

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase.from('employees' as any).select('*').order('created_at', { ascending: false });
    if (error) toast.error(error.message);
    setItems((data as any) || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const startEdit = (e: Employee) => {
    setEditing(e.id);
    setForm({
      name: e.name,
      phone: e.phone || '',
      role: e.role || '',
      monthly_salary: String(e.monthly_salary ?? ''),
      notes: e.notes || '',
      is_active: e.is_active,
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

  return (
    <div>
      <div className="mb-8">
        <h1 className="font-heading text-3xl font-bold uppercase tracking-wider text-foreground">Employees & Salary</h1>
        <p className="font-body text-sm text-muted-foreground mt-1">Manage employees and their monthly salary.</p>
      </div>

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
    </div>
  );
};

export default EmployeesManager;

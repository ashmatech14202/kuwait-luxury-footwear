import { useState } from 'react';
import { usePaymentMethods, useAddPaymentMethod, useUpdatePaymentMethod, useDeletePaymentMethod, type PaymentMethod } from '@/hooks/usePaymentMethods';
import { Plus, Pencil, Trash2, X, Wallet, Banknote } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { toast } from 'sonner';

const emptyForm = {
  name: '', name_ar: '', instructions: '', instructions_ar: '',
  account_details: '', is_cod: false, is_active: true, sort_order: 0,
};

const PaymentMethodsManager = () => {
  const { data: methods = [], isLoading } = usePaymentMethods();
  const addMethod = useAddPaymentMethod();
  const updateMethod = useUpdatePaymentMethod();
  const deleteMethod = useDeletePaymentMethod();
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<PaymentMethod | null>(null);
  const [form, setForm] = useState(emptyForm);

  const openAdd = () => { setEditing(null); setForm(emptyForm); setShowForm(true); };
  const openEdit = (m: PaymentMethod) => {
    setEditing(m);
    setForm({
      name: m.name, name_ar: m.name_ar, instructions: m.instructions, instructions_ar: m.instructions_ar,
      account_details: m.account_details, is_cod: m.is_cod, is_active: m.is_active, sort_order: m.sort_order,
    });
    setShowForm(true);
  };
  const close = () => { setShowForm(false); setEditing(null); };

  const handleSave = async () => {
    if (!form.name.trim()) { toast.error('Name is required'); return; }
    try {
      if (editing) {
        await updateMethod.mutateAsync({ id: editing.id, ...form });
        toast.success('Payment method updated');
      } else {
        await addMethod.mutateAsync(form);
        toast.success('Payment method added');
      }
      close();
    } catch { toast.error('Failed to save'); }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this payment method?')) return;
    try { await deleteMethod.mutateAsync(id); toast.success('Deleted'); } catch { toast.error('Failed to delete'); }
  };

  const toggleActive = async (m: PaymentMethod) => {
    try { await updateMethod.mutateAsync({ id: m.id, is_active: !m.is_active }); } catch { toast.error('Failed to update'); }
  };

  if (isLoading) return <p className="text-center py-10 text-muted-foreground font-body">Loading...</p>;

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="font-heading text-3xl font-bold uppercase tracking-wider text-foreground">Payment Methods</h1>
          <p className="font-body text-sm text-muted-foreground mt-1">{methods.length} methods · shown at checkout</p>
        </div>
        <Button onClick={openAdd} className="gap-2"><Plus className="w-4 h-4" /> Add Method</Button>
      </div>

      <div className="bg-card border border-border rounded-lg overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-border">
              <th className="text-left p-4 font-heading text-xs uppercase tracking-wider text-muted-foreground">Name</th>
              <th className="text-left p-4 font-heading text-xs uppercase tracking-wider text-muted-foreground hidden md:table-cell">Account / Details</th>
              <th className="text-left p-4 font-heading text-xs uppercase tracking-wider text-muted-foreground">Type</th>
              <th className="text-left p-4 font-heading text-xs uppercase tracking-wider text-muted-foreground">Status</th>
              <th className="text-right p-4 font-heading text-xs uppercase tracking-wider text-muted-foreground">Actions</th>
            </tr>
          </thead>
          <tbody>
            {methods.map(m => (
              <tr key={m.id} className="border-b border-border last:border-0 hover:bg-secondary/50 transition-colors">
                <td className="p-4">
                  <div className="flex items-center gap-2">
                    {m.is_cod ? <Banknote className="w-4 h-4 text-primary shrink-0" /> : <Wallet className="w-4 h-4 text-primary shrink-0" />}
                    <div>
                      <p className="font-body text-sm font-semibold text-foreground">{m.name}</p>
                      {m.name_ar && <p className="font-body text-xs text-muted-foreground" dir="rtl">{m.name_ar}</p>}
                    </div>
                  </div>
                </td>
                <td className="p-4 font-body text-xs text-muted-foreground hidden md:table-cell max-w-xs truncate">{m.account_details || '—'}</td>
                <td className="p-4">
                  <span className={`px-2 py-1 text-xs font-body font-bold rounded-full uppercase ${m.is_cod ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'}`}>
                    {m.is_cod ? 'Cash' : 'Manual'}
                  </span>
                </td>
                <td className="p-4"><Switch checked={m.is_active} onCheckedChange={() => toggleActive(m)} /></td>
                <td className="p-4 text-right">
                  <div className="flex items-center justify-end gap-1">
                    <button onClick={() => openEdit(m)} className="p-2 hover:bg-secondary rounded-md transition-colors"><Pencil className="w-4 h-4 text-muted-foreground" /></button>
                    <button onClick={() => handleDelete(m.id)} className="p-2 hover:bg-destructive/10 rounded-md transition-colors"><Trash2 className="w-4 h-4 text-destructive" /></button>
                  </div>
                </td>
              </tr>
            ))}
            {methods.length === 0 && (
              <tr><td colSpan={5} className="p-8 text-center text-muted-foreground font-body text-sm">No payment methods yet</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {showForm && (
        <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-start justify-center p-4 overflow-y-auto">
          <div className="bg-card border border-border w-full max-w-lg my-8 p-6 md:p-8 rounded-lg shadow-lg">
            <div className="flex items-center justify-between mb-6">
              <h2 className="font-heading text-xl font-bold uppercase tracking-wider text-foreground">{editing ? 'Edit' : 'Add'} Payment Method</h2>
              <button onClick={close} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="font-body text-xs uppercase tracking-wider text-muted-foreground mb-1 block">Name (English) *</label>
                  <Input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} placeholder="Cash on Delivery" />
                </div>
                <div>
                  <label className="font-body text-xs uppercase tracking-wider text-muted-foreground mb-1 block">Name (Arabic)</label>
                  <Input value={form.name_ar} onChange={e => setForm(p => ({ ...p, name_ar: e.target.value }))} placeholder="الدفع عند الاستلام" dir="rtl" />
                </div>
              </div>
              <div>
                <label className="font-body text-xs uppercase tracking-wider text-muted-foreground mb-1 block">Instructions (English)</label>
                <textarea value={form.instructions} onChange={e => setForm(p => ({ ...p, instructions: e.target.value }))} placeholder="Shown to customer after selecting this method"
                  className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm min-h-[70px]" />
              </div>
              <div>
                <label className="font-body text-xs uppercase tracking-wider text-muted-foreground mb-1 block">Instructions (Arabic)</label>
                <textarea value={form.instructions_ar} onChange={e => setForm(p => ({ ...p, instructions_ar: e.target.value }))} placeholder="التعليمات بالعربية" dir="rtl"
                  className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm min-h-[70px]" />
              </div>
              <div>
                <label className="font-body text-xs uppercase tracking-wider text-muted-foreground mb-1 block">Account / Payment Details</label>
                <textarea value={form.account_details} onChange={e => setForm(p => ({ ...p, account_details: e.target.value }))} placeholder="e.g. NBK — 1234567890 / IBAN KW..."
                  className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm min-h-[60px]" />
                <p className="font-body text-[11px] text-muted-foreground mt-1">Shown to the customer after they place the order (leave empty for COD).</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="flex items-center gap-3 border border-border rounded-md p-3">
                  <Switch checked={form.is_cod} onCheckedChange={v => setForm(p => ({ ...p, is_cod: v }))} />
                  <label className="font-body text-sm text-foreground">Cash on Delivery</label>
                </div>
                <div>
                  <label className="font-body text-xs uppercase tracking-wider text-muted-foreground mb-1 block">Sort Order</label>
                  <Input type="number" min="0" value={form.sort_order} onChange={e => setForm(p => ({ ...p, sort_order: Number(e.target.value) }))} />
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Switch checked={form.is_active} onCheckedChange={v => setForm(p => ({ ...p, is_active: v }))} />
                <label className="font-body text-sm text-foreground">Active</label>
              </div>
              <div className="flex gap-3 pt-2">
                <Button onClick={handleSave} className="flex-1">{editing ? 'Update' : 'Save'}</Button>
                <Button variant="outline" onClick={close}>Cancel</Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PaymentMethodsManager;

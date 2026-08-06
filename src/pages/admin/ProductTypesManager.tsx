import { useState } from 'react';
import {
  useProductTypes, useAddProductType, useUpdateProductType, useDeleteProductType,
  slugifyType, type DbProductType,
} from '@/hooks/useProductTypes';
import { useProducts } from '@/hooks/useDatabase';
import { Plus, Pencil, Trash2, X, Shapes } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { toast } from 'sonner';

const emptyForm = {
  name: '', name_ar: '', slug: '',
  has_sizes: false, has_colors: false,
  is_active: true, sort_order: 0,
};

const ProductTypesManager = () => {
  const { data: types = [], isLoading } = useProductTypes();
  const { data: products = [] } = useProducts();
  const addType = useAddProductType();
  const updateType = useUpdateProductType();
  const deleteType = useDeleteProductType();

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<DbProductType | null>(null);
  const [form, setForm] = useState({ ...emptyForm });

  const countByType = products.reduce<Record<string, number>>((acc, p) => {
    const id = (p as any).product_type_id;
    if (id) acc[id] = (acc[id] || 0) + 1;
    return acc;
  }, {});

  const openAdd = () => {
    setEditing(null);
    setForm({ ...emptyForm, sort_order: types.length + 1 });
    setShowForm(true);
  };

  const openEdit = (t: DbProductType) => {
    setEditing(t);
    setForm({
      name: t.name, name_ar: t.name_ar || '', slug: t.slug,
      has_sizes: t.has_sizes, has_colors: t.has_colors,
      is_active: t.is_active, sort_order: t.sort_order,
    });
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) { toast.error('Type name is required'); return; }
    const slug = slugifyType(form.slug || name);
    if (!slug) { toast.error('Invalid slug'); return; }

    try {
      if (editing) {
        await updateType.mutateAsync({ id: editing.id, ...form, name, slug });
        toast.success('Item type updated');
      } else {
        await addType.mutateAsync({ ...form, name, slug });
        toast.success('Item type created');
      }
      setShowForm(false);
    } catch (err: any) {
      toast.error(err?.message?.includes('duplicate') ? 'That slug already exists' : (err?.message || 'Save failed'));
    }
  };

  const handleDelete = async (t: DbProductType) => {
    const count = countByType[t.id] || 0;
    if (!confirm(`Delete "${t.name}"?${count ? ` ${count} product(s) will lose their item type.` : ''}`)) return;
    try {
      await deleteType.mutateAsync(t.id);
      toast.success('Item type deleted');
    } catch (err: any) {
      toast.error(err?.message || 'Delete failed');
    }
  };

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="font-heading text-3xl font-bold uppercase tracking-wider text-foreground">Item Types</h1>
          <p className="font-body text-sm text-muted-foreground mt-1">
            Shoes, watches, bags, perfumes… control which types use sizes and colors.
          </p>
        </div>
        <button onClick={openAdd} className="flex items-center gap-2 bg-primary text-primary-foreground px-5 py-2.5 rounded-md font-body text-sm font-bold tracking-wider uppercase hover:bg-primary/90 transition-all">
          <Plus className="w-4 h-4" /> Add Item Type
        </button>
      </div>

      {isLoading ? (
        <p className="text-center py-10 text-muted-foreground">Loading...</p>
      ) : types.length === 0 ? (
        <div className="bg-card border border-border rounded-lg p-10 text-center">
          <Shapes className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
          <p className="font-body text-sm text-muted-foreground">No item types yet.</p>
        </div>
      ) : (
        <div className="bg-card border border-border rounded-lg overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left p-4 font-heading text-xs uppercase tracking-wider text-muted-foreground">Type</th>
                <th className="text-left p-4 font-heading text-xs uppercase tracking-wider text-muted-foreground hidden md:table-cell">Slug</th>
                <th className="text-left p-4 font-heading text-xs uppercase tracking-wider text-muted-foreground">Options</th>
                <th className="text-left p-4 font-heading text-xs uppercase tracking-wider text-muted-foreground">Products</th>
                <th className="text-left p-4 font-heading text-xs uppercase tracking-wider text-muted-foreground">Status</th>
                <th className="text-right p-4 font-heading text-xs uppercase tracking-wider text-muted-foreground">Actions</th>
              </tr>
            </thead>
            <tbody>
              {types.map(t => (
                <tr key={t.id} className="border-b border-border last:border-0 hover:bg-secondary/50 transition-colors">
                  <td className="p-4">
                    <p className="font-body text-sm font-semibold text-foreground">{t.name}</p>
                    {t.name_ar && <p className="font-body text-xs text-muted-foreground" dir="rtl">{t.name_ar}</p>}
                  </td>
                  <td className="p-4 font-body text-sm text-muted-foreground hidden md:table-cell">{t.slug}</td>
                  <td className="p-4">
                    <div className="flex flex-wrap gap-1">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-body font-bold uppercase ${t.has_sizes ? 'bg-primary/10 text-primary' : 'bg-secondary text-muted-foreground'}`}>
                        {t.has_sizes ? 'Sizes' : 'No sizes'}
                      </span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-body font-bold uppercase ${t.has_colors ? 'bg-primary/10 text-primary' : 'bg-secondary text-muted-foreground'}`}>
                        {t.has_colors ? 'Colors' : 'No colors'}
                      </span>
                    </div>
                  </td>
                  <td className="p-4 font-body text-sm text-foreground">{countByType[t.id] || 0}</td>
                  <td className="p-4">
                    <span className={`px-2 py-1 text-xs font-body font-bold rounded-full uppercase ${t.is_active ? 'bg-green-500/10 text-green-600' : 'bg-red-500/10 text-red-600'}`}>
                      {t.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="p-4 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button onClick={() => openEdit(t)} className="p-2 hover:bg-secondary rounded-md transition-colors"><Pencil className="w-4 h-4 text-muted-foreground" /></button>
                      <button onClick={() => handleDelete(t)} className="p-2 hover:bg-destructive/10 rounded-md transition-colors"><Trash2 className="w-4 h-4 text-destructive" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showForm && (
        <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-start justify-center p-4 overflow-y-auto">
          <div className="bg-card border border-border rounded-lg w-full max-w-lg my-8">
            <div className="flex items-center justify-between p-5 border-b border-border">
              <h2 className="font-heading text-xl font-bold uppercase tracking-wider text-foreground">
                {editing ? 'Edit Item Type' : 'New Item Type'}
              </h2>
              <button onClick={() => setShowForm(false)} className="p-2 hover:bg-secondary rounded-md transition-colors">
                <X className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-body text-xs uppercase tracking-wider text-muted-foreground mb-1">Name (English) *</label>
                  <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Watches" required />
                </div>
                <div>
                  <label className="block font-body text-xs uppercase tracking-wider text-muted-foreground mb-1">Name (Arabic)</label>
                  <Input value={form.name_ar} onChange={e => setForm({ ...form, name_ar: e.target.value })} placeholder="ساعات" dir="rtl" />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-body text-xs uppercase tracking-wider text-muted-foreground mb-1">Slug</label>
                  <Input value={form.slug} onChange={e => setForm({ ...form, slug: e.target.value })} placeholder="auto from name" />
                </div>
                <div>
                  <label className="block font-body text-xs uppercase tracking-wider text-muted-foreground mb-1">Sort Order</label>
                  <Input type="number" value={form.sort_order} onChange={e => setForm({ ...form, sort_order: +e.target.value })} />
                </div>
              </div>
              <div className="bg-secondary/30 border border-border rounded-lg p-4 space-y-3">
                <label className="flex items-center justify-between gap-3 font-body text-sm text-foreground">
                  <span>Uses <b>Sizes</b> (e.g. shoes 39–45)</span>
                  <Switch checked={form.has_sizes} onCheckedChange={v => setForm({ ...form, has_sizes: v })} />
                </label>
                <label className="flex items-center justify-between gap-3 font-body text-sm text-foreground">
                  <span>Uses <b>Colors</b></span>
                  <Switch checked={form.has_colors} onCheckedChange={v => setForm({ ...form, has_colors: v })} />
                </label>
                <label className="flex items-center justify-between gap-3 font-body text-sm text-foreground">
                  <span>Active</span>
                  <Switch checked={form.is_active} onCheckedChange={v => setForm({ ...form, is_active: v })} />
                </label>
                <p className="font-body text-xs text-muted-foreground">
                  Types with sizes off will hide the size/color fields when adding products and hide those filters on the shop page.
                </p>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="submit" disabled={addType.isPending || updateType.isPending}
                  className="flex-1 bg-primary text-primary-foreground py-3 rounded-md font-body text-sm font-bold tracking-wider uppercase hover:bg-primary/90 transition-all disabled:opacity-50">
                  {editing ? 'Save Changes' : 'Create Type'}
                </button>
                <button type="button" onClick={() => setShowForm(false)}
                  className="px-8 py-3 border border-border rounded-md font-body text-sm font-medium hover:bg-secondary transition-colors text-foreground">
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProductTypesManager;

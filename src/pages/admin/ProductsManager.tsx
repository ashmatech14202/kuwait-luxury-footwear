import ProductSearchInput from '@/components/ProductSearchInput';
import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useProducts, useAddProduct, useUpdateProduct, useDeleteProduct, type DbProduct } from '@/hooks/useDatabase';
import { useSaveVariations, useProductVariations, useAllVariationsForProducts } from '@/hooks/useProductVariations';
import { useActiveCategories } from '@/hooks/useCategories';
import { useActiveProductTypes } from '@/hooks/useProductTypes';
import { useProductCategoryIds, useSyncProductCategories } from '@/hooks/useProductCategories';
import { uploadProductImage, deleteProductImage } from '@/lib/image-upload';
import { Plus, Pencil, Trash2, X, Search, Upload, ImageIcon, Loader2, Eye, Sparkles, Copy } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Link } from 'react-router-dom';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';
import { matchesChinaFilter } from '@/lib/product-classification';

interface VariationRow {
  size: string;
  color: string;
  sku: string;
  price: string;
  stock: number;
}

const emptyForm = {
  name: '', brand: '', price: 0, original_price: null as number | null, supplier_price: 0, category: 'running',
  image: '', images: [] as string[], sku: '',
  sizes: '', colors: '', description: '', stock: 50,
  product_type_id: '' as string,
  is_active: true, is_trending: false, is_new: false, is_china: false,
};

const ProductsManager = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: products = [], isLoading } = useProducts();
  const { data: categoryList = [] } = useActiveCategories();
  const { data: productTypes = [] } = useActiveProductTypes();
  const addProduct = useAddProduct();
  const updateProduct = useUpdateProduct();
  const deleteProduct = useDeleteProduct();
  const saveVariations = useSaveVariations();
  const syncProductCategories = useSyncProductCategories();
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<DbProduct | null>(null);
  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterBrand, setFilterBrand] = useState('all');
  const [filterType, setFilterType] = useState('all');
  const [chinaOnly, setChinaOnly] = useState(false);
  const [form, setForm] = useState({ ...emptyForm });
  const [variations, setVariations] = useState<VariationRow[]>([]);
  const [extraCategoryIds, setExtraCategoryIds] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [galleryUploading, setGalleryUploading] = useState(false);
  const mainImageRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [autoOpened, setAutoOpened] = useState(false);
  const [aiGenerating, setAiGenerating] = useState(false);
  const [bulkAiProgress, setBulkAiProgress] = useState<{ current: number; total: number } | null>(null);

  const generateAiDescription = async () => {
    if (!form.name) { toast.error('Enter product name first'); return; }
    setAiGenerating(true);
    try {
      const { data, error } = await supabase.functions.invoke('generate-product-description', {
        body: {
          name: form.name, brand: form.brand, category: form.category,
          colors: form.colors.split(',').map(c => c.trim()).filter(Boolean),
          price: form.price,
        },
      });
      if (error) throw error;
      if (data?.description) {
        setForm(f => ({ ...f, description: data.description }));
        toast.success('AI description generated');
      } else throw new Error(data?.error || 'No description returned');
    } catch (e: any) {
      toast.error(e.message || 'Failed to generate');
    } finally { setAiGenerating(false); }
  };

  const bulkGenerateDescriptions = async () => {
    const targets = products.filter(p => !p.description || p.description.trim().length < 20);
    if (targets.length === 0) { toast.info('All products already have descriptions'); return; }
    if (!confirm(`Generate AI descriptions for ${targets.length} products? This may take a few minutes.`)) return;

    setBulkAiProgress({ current: 0, total: targets.length });
    let success = 0;
    try {
      const batchSize = 5;
      for (let i = 0; i < targets.length; i += batchSize) {
        const batch = targets.slice(i, i + batchSize);
        const { data, error } = await supabase.functions.invoke('generate-product-description', {
          body: {
            products: batch.map(p => ({
              id: p.id, name: p.name, brand: p.brand, category: p.category,
              colors: p.colors || [], price: Number(p.price),
            })),
          },
        });
        if (error) throw error;
        for (const r of (data?.results || [])) {
          if (r.description) {
            await supabase.from('products').update({ description: r.description }).eq('id', r.id);
            success++;
          }
        }
        setBulkAiProgress({ current: Math.min(i + batchSize, targets.length), total: targets.length });
      }
      toast.success(`Generated descriptions for ${success}/${targets.length} products`);
    } catch (e: any) {
      toast.error(e.message || 'Bulk generation failed');
    } finally {
      setBulkAiProgress(null);
    }
  };

  // Auto-open product from URL params
  useEffect(() => {
    if (products.length === 0 || autoOpened) return;

    const viewId = searchParams.get('view');
    const productName = searchParams.get('name');
    const productPrice = searchParams.get('price');
    const productColor = searchParams.get('color');
    const productSize = searchParams.get('size');

    const matchedProduct = viewId
      ? products.find(p => p.id === viewId)
      : products.find(p => {
          const matchesName = productName
            ? p.name.trim().toLowerCase() === productName.trim().toLowerCase()
            : true;
          const matchesPrice = productPrice
            ? Number(p.price) === Number(productPrice)
            : true;
          const matchesColor = productColor
            ? (p.colors || []).some(color => color.trim().toLowerCase() === productColor.trim().toLowerCase())
            : true;
          const matchesSize = productSize
            ? (p.sizes || []).some(size => String(size) === String(productSize))
            : true;

          return matchesName && matchesPrice && matchesColor && matchesSize;
        });

    if (matchedProduct) {
      openEdit(matchedProduct);
      setAutoOpened(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, products, autoOpened, setSearchParams]);

  const productIds = products.map(p => p.id);
  const { data: allVariations = [] } = useAllVariationsForProducts(productIds);
  const stockByProduct = allVariations.reduce<Record<string, number>>((acc, v) => {
    acc[v.product_id] = (acc[v.product_id] || 0) + (v.stock || 0);
    return acc;
  }, {});
  const sizeStockByProduct = allVariations.reduce<Record<string, Record<string, number>>>((acc, v) => {
    if (!acc[v.product_id]) acc[v.product_id] = {};
    const key = String(v.size);
    acc[v.product_id][key] = (acc[v.product_id][key] || 0) + (v.stock || 0);
    return acc;
  }, {});

  const brandList = Array.from(new Set(products.map(p => p.brand).filter(Boolean))).sort();

  const filtered = products.filter(p => {
    const q = search.trim().toLowerCase();
    const matchesSearch = !q ||
      (p.name || '').toLowerCase().includes(q) ||
      (p.brand || '').toLowerCase().includes(q) ||
      ((p as any).sku ? String((p as any).sku).toLowerCase().includes(q) : false) ||
      String(p.id || '').toLowerCase().includes(q);
    const matchesCategory = filterCategory === 'all' || p.category === filterCategory;
    const matchesBrand = filterBrand === 'all' || p.brand === filterBrand;
    const matchesType = filterType === 'all'
      || (filterType === 'none' ? !(p as any).product_type_id : (p as any).product_type_id === filterType);
    return matchesSearch && matchesCategory && matchesBrand && matchesType && matchesChinaFilter(p, chinaOnly);
  });

  // Item type of the product currently being edited/added — drives which fields are shown
  const selectedType = productTypes.find(t => t.id === form.product_type_id) || null;
  const typeHasSizes = selectedType ? selectedType.has_sizes : true;
  const typeHasColors = selectedType ? selectedType.has_colors : true;
  const typeNameById = productTypes.reduce<Record<string, string>>((acc, t) => { acc[t.id] = t.name; return acc; }, {});

  const openAdd = () => {
    setEditing(null);
    const defaultType = productTypes.find(t => t.slug === 'shoes') || productTypes[0];
    setForm({ ...emptyForm, product_type_id: defaultType?.id || '' });
    setVariations([]);
    setExtraCategoryIds([]);
    setShowForm(true);
  };

  const openEdit = (p: DbProduct) => {
    setEditing(p);
    setForm({
      name: p.name, brand: p.brand, price: Number(p.price),
      original_price: p.original_price ? Number(p.original_price) : null,
      supplier_price: (p as any).supplier_price ? Number((p as any).supplier_price) : 0,
      category: p.category, image: p.image, images: p.images || [],
      sku: (p as any).sku || '',
      sizes: (p.sizes || []).join(', '), colors: (p.colors || []).join(', '),
      description: p.description || '', stock: p.stock || 50,
      product_type_id: (p as any).product_type_id || '',
      is_china: p.is_china ?? false,
      is_active: p.is_active ?? true, is_trending: p.is_trending ?? false, is_new: p.is_new ?? false,
    });
    setShowForm(true);
  };

  // Load variations + linked categories when editing
  const { data: existingVariations } = useProductVariations(editing?.id || '');
  const { data: existingCategoryIds } = useProductCategoryIds(editing?.id || '');
  useEffect(() => {
    if (editing && existingVariations) {
      setVariations(existingVariations.map(v => ({
        size: v.size, color: v.color, sku: v.sku || '',
        price: v.price !== null ? String(v.price) : '', stock: v.stock,
      })));
    }
  }, [existingVariations, editing?.id]);
  useEffect(() => {
    if (editing && existingCategoryIds) {
      setExtraCategoryIds(existingCategoryIds);
    }
  }, [existingCategoryIds, editing?.id]);

  const handleMainImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadProductImage(file, 'main');
      setForm(f => ({ ...f, image: url }));
      toast.success('Main image uploaded');
    } catch { toast.error('Upload failed'); }
    finally { setUploading(false); }
  };

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files?.length) return;
    setGalleryUploading(true);
    try {
      const urls: string[] = [];
      for (const file of Array.from(files)) {
        const url = await uploadProductImage(file, 'gallery');
        urls.push(url);
      }
      setForm(f => ({ ...f, images: [...f.images, ...urls] }));
      toast.success(`${urls.length} image(s) added to gallery`);
    } catch { toast.error('Gallery upload failed'); }
    finally { setGalleryUploading(false); }
  };

  const removeGalleryImage = async (url: string) => {
    setForm(f => ({ ...f, images: f.images.filter(i => i !== url) }));
    try { await deleteProductImage(url); } catch { /* ignore */ }
  };

  const removeMainImage = async () => {
    if (form.image) {
      try { await deleteProductImage(form.image); } catch { /* ignore */ }
    }
    setForm(f => ({ ...f, image: '' }));
  };

  const generateVariations = () => {
    const sizes = form.sizes.split(',').map(s => s.trim()).filter(Boolean);
    if (!sizes.length) {
      toast.error('Add sizes first');
      return;
    }
    const newVars: VariationRow[] = sizes.map(size => {
      const existing = variations.find(v => v.size === size);
      return existing || { size, color: '', sku: '', price: '', stock: 0 };
    });
    setVariations(newVars);
  };

  const updateVariation = (idx: number, field: keyof VariationRow, value: string | number) => {
    setVariations(prev => prev.map((v, i) => i === idx ? { ...v, [field]: value } : v));
  };

  const removeVariation = (idx: number) => {
    setVariations(prev => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name || !form.brand) {
      toast.error('Name and Brand are required');
      return;
    }
    const data: any = {
      name: form.name, brand: form.brand, price: form.price,
      original_price: form.original_price, supplier_price: form.supplier_price || 0, category: form.category,
      image: form.image || '/assets/shoe-runner-1.jpg',
      images: form.images.length > 0 ? form.images : [form.image || '/assets/shoe-runner-1.jpg'],
      sku: form.sku,
      sizes: typeHasSizes ? form.sizes.split(',').map(s => parseInt(s.trim())).filter(n => !isNaN(n)) : [],
      colors: typeHasColors ? form.colors.split(',').map(c => c.trim()).filter(Boolean) : [],
      description: form.description, stock: form.stock,
      product_type_id: form.product_type_id || null,
      is_china: form.is_china,
      is_active: form.is_active, is_trending: form.is_trending, is_new: form.is_new,
    };

    try {
      let productId: string;
      if (editing) {
        await updateProduct.mutateAsync({ id: editing.id, ...data });
        productId = editing.id;
        toast.success('Product updated');
      } else {
        const result = await addProduct.mutateAsync(data);
        productId = result.id;
        toast.success('Product added');
      }
      // Save variations (only for item types that use sizes; otherwise clear any leftovers)
      if (!typeHasSizes) {
        await saveVariations.mutateAsync({ productId, variations: [] });
      } else if (variations.length > 0) {
        await saveVariations.mutateAsync({
          productId,
          variations: variations.map(v => ({
            size: v.size, color: v.color, sku: v.sku,
            price: v.price ? parseFloat(v.price) : null,
            stock: v.stock,
          })),
        });
      }
      // Save multi-category links — always include the primary category by slug
      const primaryCat = categoryList.find(c => c.slug === form.category);
      const finalCategoryIds = Array.from(new Set([
        ...(primaryCat ? [primaryCat.id] : []),
        ...extraCategoryIds,
      ]));
      await syncProductCategories.mutateAsync({ productId, categoryIds: finalCategoryIds });
      setShowForm(false);
    } catch { toast.error('Failed to save product'); }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this product?')) return;
    try {
      await deleteProduct.mutateAsync(id);
      toast.success('Product deleted');
    } catch { toast.error('Failed to delete'); }
  };

  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const handleDuplicate = async (p: DbProduct) => {
    if (!confirm(`Duplicate "${p.name}"?`)) return;
    setDuplicatingId(p.id);
    try {
      const { id, created_at, updated_at, ...rest } = p as any;
      const newProduct = await addProduct.mutateAsync({
        ...rest,
        name: `${p.name} (Copy)`,
        sku: (p as any).sku ? `${(p as any).sku}-COPY` : null,
        is_active: false,
      });
      const newId = (newProduct as any)?.id;
      if (newId) {
        // Copy variations
        const { data: vars } = await supabase.from('product_variations').select('*').eq('product_id', p.id);
        if (vars && vars.length) {
          await supabase.from('product_variations').insert(
            vars.map((v: any) => ({
              product_id: newId, size: v.size, color: v.color,
              sku: v.sku ? `${v.sku}-COPY` : null, price: v.price, stock: v.stock,
            }))
          );
        }
        // Copy category links
        const { data: links } = await supabase.from('product_categories').select('category_id, sort_order').eq('product_id', p.id);
        if (links && links.length) {
          await supabase.from('product_categories').insert(
            links.map((l: any) => ({ product_id: newId, category_id: l.category_id, sort_order: l.sort_order }))
          );
        }
      }
      toast.success('Product duplicated (saved as inactive)');
    } catch {
      toast.error('Failed to duplicate product');
    } finally {
      setDuplicatingId(null);
    }
  };


  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="font-heading text-3xl font-bold uppercase tracking-wider text-foreground">Products</h1>
          <p className="font-body text-sm text-muted-foreground mt-1">{products.length} total products</p>
        </div>
        <button onClick={openAdd} className="flex items-center gap-2 bg-primary text-primary-foreground px-5 py-2.5 rounded-md font-body text-sm font-bold tracking-wider uppercase hover:bg-primary/90 transition-all">
          <Plus className="w-4 h-4" /> Add Product
        </button>
      </div>

      <div className="mb-4">
        <button
          type="button"
          onClick={bulkGenerateDescriptions}
          disabled={!!bulkAiProgress}
          className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-md font-body text-xs font-bold uppercase tracking-wider hover:opacity-90 disabled:opacity-50 transition-all"
        >
          {bulkAiProgress ? (
            <><Loader2 className="w-4 h-4 animate-spin" /> Generating {bulkAiProgress.current}/{bulkAiProgress.total}...</>
          ) : (
            <><Sparkles className="w-4 h-4" /> AI: Generate descriptions for all products without one</>
          )}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_auto_auto_auto_auto] gap-3 mb-6">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <ProductSearchInput products={products} type="text" placeholder="Search by name, brand, or SKU..." value={search} onValueChange={setSearch}
            className="w-full pl-11 pr-4 py-3 border border-border bg-card rounded-md font-body text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-colors" />
        </div>
        <select value={filterCategory} onChange={e => setFilterCategory(e.target.value)}
          className="px-4 py-3 border border-border bg-card rounded-md font-body text-sm text-foreground focus:outline-none focus:border-primary transition-colors min-w-[160px]">
          <option value="all">All Categories</option>
          {categoryList.map(c => (
            <option key={c.id} value={c.slug}>{c.name}</option>
          ))}
        </select>
        <select value={filterBrand} onChange={e => setFilterBrand(e.target.value)}
          className="px-4 py-3 border border-border bg-card rounded-md font-body text-sm text-foreground focus:outline-none focus:border-primary transition-colors min-w-[140px]">
          <option value="all">All Brands</option>
          {brandList.map(b => (
            <option key={b} value={b}>{b}</option>
          ))}
        </select>
        <select value={filterType} onChange={e => setFilterType(e.target.value)}
          className="px-4 py-3 border border-border bg-card rounded-md font-body text-sm text-foreground focus:outline-none focus:border-primary transition-colors min-w-[150px]">
          <option value="all">All Item Types</option>
          {productTypes.map(t => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
          <option value="none">No item type</option>
        </select>
        <label className="flex items-center gap-2 px-4 py-3 border border-border bg-card rounded-md font-body text-sm text-foreground cursor-pointer">
          <Checkbox checked={chinaOnly} onCheckedChange={value => setChinaOnly(value === true)} />
          China products only
        </label>
      </div>

      {isLoading ? (
        <p className="text-center py-10 text-muted-foreground">Loading...</p>
      ) : (
        <div className="bg-card border border-border rounded-lg overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left p-4 font-heading text-xs uppercase tracking-wider text-muted-foreground">Product</th>
                <th className="text-left p-4 font-heading text-xs uppercase tracking-wider text-muted-foreground hidden md:table-cell">SKU</th>
                <th className="text-left p-4 font-heading text-xs uppercase tracking-wider text-muted-foreground">Price</th>
                <th className="text-left p-4 font-heading text-xs uppercase tracking-wider text-muted-foreground hidden md:table-cell">Category</th>
                <th className="text-left p-4 font-heading text-xs uppercase tracking-wider text-muted-foreground">Stock</th>
                <th className="text-left p-4 font-heading text-xs uppercase tracking-wider text-muted-foreground">Status</th>
                <th className="text-right p-4 font-heading text-xs uppercase tracking-wider text-muted-foreground">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(p => (
                <tr key={p.id} className="border-b border-border last:border-0 hover:bg-secondary/50 transition-colors">
                  <td className="p-4">
                    <div className="flex items-center gap-3">
                      <img src={p.image} alt={p.name} className="w-10 h-10 object-cover rounded bg-secondary" />
                      <div>
                        <p className="font-body text-sm font-semibold text-foreground">{p.name}</p>
                        <p className="font-body text-xs text-muted-foreground">{p.brand}</p>
                      </div>
                    </div>
                  </td>
                  <td className="p-4 font-body text-sm text-muted-foreground hidden md:table-cell">{(p as any).sku || '—'}</td>
                  <td className="p-4">
                    <p className="font-body text-sm font-bold text-primary">{Number(p.price)} KWD</p>
                    {p.original_price && <p className="font-body text-xs text-muted-foreground line-through">{Number(p.original_price)} KWD</p>}
                    {(p as any).supplier_price > 0 && (
                      <p className="font-body text-[11px] text-muted-foreground mt-0.5">
                        Cost: {Number((p as any).supplier_price).toFixed(2)} ·{' '}
                        <span className={`font-bold ${Number(p.price) - Number((p as any).supplier_price) >= 0 ? 'text-emerald-600' : 'text-destructive'}`}>
                          +{(Number(p.price) - Number((p as any).supplier_price)).toFixed(2)}
                        </span>
                      </p>
                    )}
                  </td>
                  <td className="p-4 font-body text-sm capitalize text-foreground hidden md:table-cell">{p.category}</td>
                  <td className="p-4 font-body text-sm text-foreground min-w-[180px]">
                    <div className="flex flex-col gap-1">
                      <span className="text-xs text-muted-foreground">Total: <span className={`font-bold ${(stockByProduct[p.id] ?? 0) === 0 ? 'text-destructive' : 'text-foreground'}`}>{stockByProduct[p.id] ?? 0}</span></span>
                      {sizeStockByProduct[p.id] && Object.keys(sizeStockByProduct[p.id]).length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {Object.entries(sizeStockByProduct[p.id])
                            .sort(([a], [b]) => Number(a) - Number(b))
                            .map(([size, qty]) => (
                              <span
                                key={size}
                                className={`px-1.5 py-0.5 rounded text-[10px] font-body font-semibold border ${qty === 0 ? 'border-destructive/30 bg-destructive/10 text-destructive' : 'border-border bg-secondary text-foreground'}`}
                                title={`Size ${size}: ${qty} in stock`}
                              >
                                {size}:{qty}
                              </span>
                            ))}
                        </div>
                      ) : (
                        <span className="text-[10px] text-muted-foreground italic">No sizes</span>
                      )}
                    </div>
                  </td>
                  <td className="p-4">
                    <span className={`px-2 py-1 text-xs font-body font-bold rounded-full uppercase ${p.is_active ? 'bg-green-500/10 text-green-600' : 'bg-red-500/10 text-red-600'}`}>
                      {p.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="p-4 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Link to={`/product/${p.id}`} target="_blank" rel="noopener noreferrer" className="p-2 hover:bg-secondary rounded-md transition-colors" title="View product"><Eye className="w-4 h-4 text-muted-foreground" /></Link>
                      <button onClick={() => openEdit(p)} className="p-2 hover:bg-secondary rounded-md transition-colors"><Pencil className="w-4 h-4 text-muted-foreground" /></button>
                      <button onClick={() => handleDuplicate(p)} disabled={duplicatingId === p.id} className="p-2 hover:bg-secondary rounded-md transition-colors disabled:opacity-50" title="Duplicate product">{duplicatingId === p.id ? <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" /> : <Copy className="w-4 h-4 text-muted-foreground" />}</button>
                      <button onClick={() => handleDelete(p.id)} className="p-2 hover:bg-destructive/10 rounded-md transition-colors"><Trash2 className="w-4 h-4 text-destructive" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Product Form Modal */}
      {showForm && (
        <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-start justify-center p-4 overflow-y-auto">
          <div className="bg-card border border-border w-full max-w-3xl my-8 p-6 md:p-8 rounded-lg shadow-lg">
            <div className="flex items-center justify-between mb-6">
              <h2 className="font-heading text-2xl font-bold uppercase tracking-wider text-foreground">{editing ? 'Edit' : 'Add'} Product</h2>
              <button onClick={() => setShowForm(false)} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Basic Info */}
              <div className="bg-secondary/30 border border-border rounded-lg p-5 space-y-4">
                <h3 className="font-heading text-sm font-bold uppercase tracking-wider text-muted-foreground">Basic Information</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-body text-xs uppercase tracking-wider text-muted-foreground mb-1">Product Name *</label>
                    <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required placeholder="e.g. Air Max 90" />
                  </div>
                  <div>
                    <label className="block font-body text-xs uppercase tracking-wider text-muted-foreground mb-1">Brand *</label>
                    <Input value={form.brand} onChange={e => setForm({ ...form, brand: e.target.value })} required placeholder="e.g. Nike" />
                  </div>
                  <div>
                    <label className="block font-body text-xs uppercase tracking-wider text-muted-foreground mb-1">SKU</label>
                    <Input value={form.sku} onChange={e => setForm({ ...form, sku: e.target.value })} placeholder="e.g. NKE-AM90-BLK" />
                  </div>
                  <div>
                    <label className="block font-body text-xs uppercase tracking-wider text-muted-foreground mb-1">Primary Category</label>
                    <select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}
                      className="w-full h-10 px-3 border border-input bg-background rounded-md font-body text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      {categoryList.length > 0
                        ? categoryList.map(c => <option key={c.id} value={c.slug}>{c.name}</option>)
                        : ['running','basketball','football','training','lifestyle','trail','women'].map(c => <option key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</option>)
                      }
                    </select>
                  </div>
                  <div>
                    <label className="block font-body text-xs uppercase tracking-wider text-muted-foreground mb-1">Item Type *</label>
                    <select value={form.product_type_id} onChange={e => setForm({ ...form, product_type_id: e.target.value })}
                      className="w-full h-10 px-3 border border-input bg-background rounded-md font-body text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <option value="">— Select item type —</option>
                      {productTypes.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </select>
                    <p className="font-body text-xs text-muted-foreground mt-1">
                      {selectedType
                        ? `${selectedType.has_sizes ? 'Sizes' : 'No sizes'} · ${selectedType.has_colors ? 'Colors' : 'No colors'}`
                        : 'Manage types in Item Types'}
                    </p>
                  </div>
                </div>
                {/* Multi-category assignment */}
                <div className="flex items-center gap-3">
                  <Switch id="product-china" checked={form.is_china} onCheckedChange={v => setForm({ ...form, is_china: v })} />
                  <label htmlFor="product-china" className="font-body text-sm text-foreground">China Product</label>
                </div>
                {categoryList.length > 0 && (
                  <div>
                    <label className="block font-body text-xs uppercase tracking-wider text-muted-foreground mb-2">
                      Additional Categories
                      <span className="ml-2 normal-case tracking-normal text-muted-foreground/70">(product appears in all selected)</span>
                    </label>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-2 p-3 bg-background border border-border rounded-md max-h-48 overflow-y-auto">
                      {categoryList.map(c => {
                        const isPrimary = c.slug === form.category;
                        const checked = isPrimary || extraCategoryIds.includes(c.id);
                        return (
                          <label key={c.id} className={`flex items-center gap-2 font-body text-sm ${isPrimary ? 'opacity-60' : 'cursor-pointer'} text-foreground`}>
                            <Checkbox
                              checked={checked}
                              disabled={isPrimary}
                              onCheckedChange={(v) => {
                                setExtraCategoryIds(prev =>
                                  v ? Array.from(new Set([...prev, c.id])) : prev.filter(id => id !== c.id)
                                );
                              }}
                            />
                            <span className="truncate">{c.name}{isPrimary && ' (primary)'}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-body text-xs uppercase tracking-wider text-muted-foreground">Description</label>
                    <button
                      type="button"
                      onClick={generateAiDescription}
                      disabled={aiGenerating || !form.name}
                      className="flex items-center gap-1.5 px-3 py-1 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded text-xs font-bold uppercase tracking-wider hover:opacity-90 disabled:opacity-50 transition-all"
                      title={!form.name ? 'Enter product name first' : 'Generate with AI'}
                    >
                      {aiGenerating ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                      {aiGenerating ? 'Writing...' : 'Write with AI'}
                    </button>
                  </div>
                  <textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} rows={3} placeholder="Product description..."
                    className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none" />
                </div>
              </div>

              {/* Pricing & Stock */}
              <div className="bg-secondary/30 border border-border rounded-lg p-5 space-y-4">
                <h3 className="font-heading text-sm font-bold uppercase tracking-wider text-muted-foreground">Pricing & Stock</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block font-body text-xs uppercase tracking-wider text-muted-foreground mb-1">Regular Price (KWD) *</label>
                    <Input type="number" step="0.01" value={form.price} onChange={e => setForm({ ...form, price: +e.target.value })} required />
                  </div>
                  <div>
                    <label className="block font-body text-xs uppercase tracking-wider text-muted-foreground mb-1">Discount Price (KWD)</label>
                    <Input type="number" step="0.01" value={form.original_price || ''} onChange={e => setForm({ ...form, original_price: e.target.value ? +e.target.value : null })} placeholder="Original before discount" />
                    <p className="font-body text-xs text-muted-foreground mt-1">Set original price here if on sale</p>
                  </div>
                  <div>
                    <label className="block font-body text-xs uppercase tracking-wider text-muted-foreground mb-1">Supplier Price (KWD) <span className="text-primary">🔒 Admin only</span></label>
                    <Input type="number" step="0.01" value={form.supplier_price || ''} onChange={e => setForm({ ...form, supplier_price: e.target.value ? +e.target.value : 0 })} placeholder="Your cost / buy price" />
                    {form.price > 0 && form.supplier_price > 0 && (
                      <p className="font-body text-xs mt-1">
                        <span className="text-muted-foreground">Profit per sale: </span>
                        <span className={`font-bold ${form.price - form.supplier_price >= 0 ? 'text-primary' : 'text-destructive'}`}>
                          {(form.price - form.supplier_price).toFixed(3)} KWD
                        </span>
                        <span className="text-muted-foreground"> ({form.price > 0 ? (((form.price - form.supplier_price) / form.price) * 100).toFixed(1) : 0}% margin)</span>
                      </p>
                    )}
                  </div>
                </div>
                <div>
                  <label className="block font-body text-xs uppercase tracking-wider text-muted-foreground mb-1">Stock</label>
                  {typeHasSizes ? (
                    <p className="font-body text-sm text-muted-foreground">Managed per size in the Variations section below.</p>
                  ) : (
                    <Input type="number" value={form.stock} onChange={e => setForm({ ...form, stock: +e.target.value })} placeholder="e.g. 25" />
                  )}
                </div>
              </div>

              {/* Images */}
              <div className="bg-secondary/30 border border-border rounded-lg p-5 space-y-4">
                <h3 className="font-heading text-sm font-bold uppercase tracking-wider text-muted-foreground">Images</h3>
                
                {/* Main Image */}
                <div>
                  <label className="block font-body text-xs uppercase tracking-wider text-muted-foreground mb-2">Main Product Image</label>
                  <div className="flex items-start gap-4">
                    {form.image ? (
                      <div className="relative w-32 h-32 rounded-lg overflow-hidden border border-border bg-secondary">
                        <img src={form.image} alt="Main" className="w-full h-full object-cover" />
                        <button type="button" onClick={removeMainImage}
                          className="absolute top-1 right-1 w-6 h-6 bg-destructive text-destructive-foreground rounded-full flex items-center justify-center text-xs hover:bg-destructive/80">
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <div className="w-32 h-32 rounded-lg border-2 border-dashed border-border flex items-center justify-center bg-secondary/50">
                        <ImageIcon className="w-8 h-8 text-muted-foreground" />
                      </div>
                    )}
                    <div>
                      <input ref={mainImageRef} type="file" accept="image/*" onChange={handleMainImageUpload} className="hidden" />
                      <button type="button" onClick={() => mainImageRef.current?.click()} disabled={uploading}
                        className="flex items-center gap-2 px-4 py-2 border border-border rounded-md font-body text-sm hover:bg-secondary transition-colors disabled:opacity-50">
                        {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                        {uploading ? 'Uploading...' : 'Upload Image'}
                      </button>
                      <p className="font-body text-xs text-muted-foreground mt-2">Or paste URL:</p>
                      <Input value={form.image} onChange={e => setForm({ ...form, image: e.target.value })} placeholder="https://..." className="mt-1 text-xs" />
                    </div>
                  </div>
                </div>

                {/* Gallery */}
                <div>
                  <label className="block font-body text-xs uppercase tracking-wider text-muted-foreground mb-2">Gallery Images</label>
                  <div className="flex flex-wrap gap-3">
                    {form.images.map((img, idx) => (
                      <div key={idx} className="relative w-24 h-24 rounded-lg overflow-hidden border border-border bg-secondary">
                        <img src={img} alt={`Gallery ${idx + 1}`} className="w-full h-full object-cover" />
                        <button type="button" onClick={() => removeGalleryImage(img)}
                          className="absolute top-1 right-1 w-5 h-5 bg-destructive text-destructive-foreground rounded-full flex items-center justify-center text-xs hover:bg-destructive/80">
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                    <div>
                      <input ref={galleryRef} type="file" accept="image/*" multiple onChange={handleGalleryUpload} className="hidden" />
                      <button type="button" onClick={() => galleryRef.current?.click()} disabled={galleryUploading}
                        className="w-24 h-24 border-2 border-dashed border-border rounded-lg flex flex-col items-center justify-center gap-1 hover:border-primary transition-colors disabled:opacity-50">
                        {galleryUploading ? <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /> : <Plus className="w-5 h-5 text-muted-foreground" />}
                        <span className="font-body text-xs text-muted-foreground">Add</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Sizes & Colors — only for item types that use them */}
              {(typeHasSizes || typeHasColors) && (
              <div className="bg-secondary/30 border border-border rounded-lg p-5 space-y-4">
                <h3 className="font-heading text-sm font-bold uppercase tracking-wider text-muted-foreground">
                  {typeHasSizes && typeHasColors ? 'Sizes & Colors' : typeHasSizes ? 'Sizes' : 'Colors'}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {typeHasSizes && (
                  <div>
                    <label className="block font-body text-xs uppercase tracking-wider text-muted-foreground mb-1">Sizes (comma separated)</label>
                    <Input value={form.sizes} onChange={e => setForm({ ...form, sizes: e.target.value })} placeholder="39, 40, 41, 42, 43" />
                  </div>
                  )}
                  {typeHasColors && (
                  <div>
                    <label className="block font-body text-xs uppercase tracking-wider text-muted-foreground mb-1">Colors (comma separated)</label>
                    <Input value={form.colors} onChange={e => setForm({ ...form, colors: e.target.value })} placeholder="Black, White, Brown" />
                  </div>
                  )}
                </div>
              </div>
              )}

              {/* Stock per Size — only for item types that use sizes */}
              {typeHasSizes && (
              <div className="bg-secondary/30 border border-border rounded-lg p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-heading text-sm font-bold uppercase tracking-wider text-muted-foreground">Stock per Size</h3>
                  <button type="button" onClick={generateVariations}
                    className="font-body text-xs font-bold uppercase tracking-wider text-primary hover:text-primary/80 transition-colors">
                    Generate from Sizes
                  </button>
                </div>
                {variations.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-border">
                          <th className="text-left py-2 px-2 font-body text-xs uppercase tracking-wider text-muted-foreground">Size</th>
                          <th className="text-left py-2 px-2 font-body text-xs uppercase tracking-wider text-muted-foreground">Stock</th>
                          <th className="py-2 px-2"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {variations.map((v, i) => (
                          <tr key={i} className="border-b border-border last:border-0">
                            <td className="py-2 px-2">
                              <Input value={v.size} onChange={e => updateVariation(i, 'size', e.target.value)} className="h-8 text-xs w-24" placeholder="e.g. 42" />
                            </td>
                            <td className="py-2 px-2">
                              <Input type="number" value={v.stock} onChange={e => updateVariation(i, 'stock', +e.target.value)} className="h-8 text-xs w-24" />
                            </td>
                            <td className="py-2 px-2">
                              <button type="button" onClick={() => removeVariation(i)} className="text-destructive hover:text-destructive/80">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="font-body text-xs text-muted-foreground">No sizes yet. Add sizes above and click "Generate from Sizes", or add rows manually.</p>
                )}
                <button type="button" onClick={() => setVariations([...variations, { size: '', color: '', sku: '', price: '', stock: 0 }])}
                  className="flex items-center gap-1 font-body text-xs font-bold text-muted-foreground hover:text-foreground transition-colors">
                  <Plus className="w-3 h-3" /> Add Size
                </button>
              </div>
              )}

              {/* Status Toggles */}
              <div className="bg-secondary/30 border border-border rounded-lg p-5 space-y-3">
                <h3 className="font-heading text-sm font-bold uppercase tracking-wider text-muted-foreground">Status</h3>
                <div className="flex flex-wrap gap-6">
                  <label className="flex items-center gap-2 font-body text-sm text-foreground">
                    <Switch checked={form.is_active} onCheckedChange={v => setForm({ ...form, is_active: v })} />
                    Active
                  </label>
                  <label className="flex items-center gap-2 font-body text-sm text-foreground">
                    <Switch checked={form.is_trending} onCheckedChange={v => setForm({ ...form, is_trending: v })} />
                    Trending
                  </label>
                  <label className="flex items-center gap-2 font-body text-sm text-foreground">
                    <Switch checked={form.is_new} onCheckedChange={v => setForm({ ...form, is_new: v })} />
                    New Arrival
                  </label>
                </div>
              </div>

              {/* Actions */}
              <div className="flex gap-3 pt-2">
                <button type="submit" disabled={addProduct.isPending || updateProduct.isPending || saveVariations.isPending}
                  className="flex-1 bg-primary text-primary-foreground py-3 rounded-md font-body text-sm font-bold tracking-wider uppercase hover:bg-primary/90 transition-all disabled:opacity-50">
                  {addProduct.isPending || updateProduct.isPending ? 'Saving...' : editing ? 'Save Changes' : 'Add Product'}
                </button>
                <button type="button" onClick={() => setShowForm(false)} className="px-8 py-3 border border-border rounded-md font-body text-sm font-medium hover:bg-secondary transition-colors text-foreground">Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProductsManager;

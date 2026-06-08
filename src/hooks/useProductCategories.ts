import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface DbProductCategory {
  id: string;
  product_id: string;
  category_id: string;
  sort_order: number | null;
  created_at: string;
}

/** All links — useful to compute counts or memberships across the app. */
export const useAllProductCategories = () => useQuery({
  queryKey: ['product_categories'],
  queryFn: async () => {
    const { data, error } = await supabase
      .from('product_categories')
      .select('*');
    if (error) throw error;
    return data as DbProductCategory[];
  },
});

/** Categories linked to a single product. */
export const useProductCategoryIds = (productId: string) => useQuery({
  queryKey: ['product_categories', 'product', productId],
  queryFn: async () => {
    const { data, error } = await supabase
      .from('product_categories')
      .select('category_id')
      .eq('product_id', productId);
    if (error) throw error;
    return (data || []).map(r => r.category_id);
  },
  enabled: !!productId,
});

/** Products linked to a single category, ordered by admin-defined sort_order then creation. */
export const useCategoryProductIds = (categoryId: string) => useQuery({
  queryKey: ['product_categories', 'category', categoryId],
  queryFn: async () => {
    const { data, error } = await supabase
      .from('product_categories')
      .select('product_id, sort_order, created_at')
      .eq('category_id', categoryId)
      .order('sort_order', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data || []).map(r => r.product_id);
  },
  enabled: !!categoryId,
});

/** Replace the full set of categories for a product. */
export const useSyncProductCategories = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ productId, categoryIds }: { productId: string; categoryIds: string[] }) => {
      const { error: delErr } = await supabase
        .from('product_categories')
        .delete()
        .eq('product_id', productId);
      if (delErr) throw delErr;
      if (categoryIds.length > 0) {
        const rows = categoryIds.map(cid => ({ product_id: productId, category_id: cid }));
        const { error: insErr } = await supabase.from('product_categories').insert(rows);
        if (insErr) throw insErr;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['product_categories'] }),
  });
};

/** Replace the full set of products for a category. The array order is persisted as sort_order. */
export const useSyncCategoryProducts = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ categoryId, productIds }: { categoryId: string; productIds: string[] }) => {
      const { error: delErr } = await supabase
        .from('product_categories')
        .delete()
        .eq('category_id', categoryId);
      if (delErr) throw delErr;
      if (productIds.length > 0) {
        const rows = productIds.map((pid, idx) => ({
          product_id: pid,
          category_id: categoryId,
          sort_order: idx,
        }));
        const { error: insErr } = await supabase.from('product_categories').insert(rows);
        if (insErr) throw insErr;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['product_categories'] }),
  });
};

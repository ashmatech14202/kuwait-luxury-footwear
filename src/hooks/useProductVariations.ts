import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface ProductVariation {
  id: string;
  product_id: string;
  size: string;
  color: string;
  sku: string;
  price: number | null;
  stock: number;
  created_at: string;
  updated_at: string;
}

export interface ProductVariationInsert {
  product_id: string;
  size: string;
  color: string;
  sku?: string;
  price?: number | null;
  stock: number;
}

export const useProductVariations = (productId: string) => useQuery({
  queryKey: ['product-variations', productId],
  queryFn: async () => {
    const { data, error } = await supabase
      .from('product_variations')
      .select('*')
      .eq('product_id', productId)
      .order('size', { ascending: true });
    if (error) throw error;
    return data as ProductVariation[];
  },
  enabled: !!productId,
});

export const useSaveVariations = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ productId, variations }: { productId: string; variations: Omit<ProductVariationInsert, 'product_id'>[] }) => {
      // Delete existing variations
      await supabase.from('product_variations').delete().eq('product_id', productId);
      // Insert new ones
      if (variations.length > 0) {
        const rows = variations.map(v => ({ ...v, product_id: productId }));
        const { error } = await supabase.from('product_variations').insert(rows as any);
        if (error) throw error;
      }
    },
    onSuccess: (_, { productId }) => {
      qc.invalidateQueries({ queryKey: ['product-variations', productId] });
      qc.invalidateQueries({ queryKey: ['product-variations'] });
    },
  });
};

export const useAllProductVariations = () => useQuery({
  queryKey: ['product-variations', 'all'],
  queryFn: async () => {
    const pageSize = 1000;
    const all: ProductVariation[] = [];
    let from = 0;
    while (true) {
      const { data, error } = await supabase
        .from('product_variations')
        .select('*')
        .range(from, from + pageSize - 1);
      if (error) throw error;
      const rows = (data || []) as ProductVariation[];
      all.push(...rows);
      if (rows.length < pageSize) break;
      from += pageSize;
    }
    return all;
  },
});

export const useAllVariationsForProducts = (productIds: string[]) => useQuery({
  queryKey: ['product-variations', 'bulk', [...productIds].sort().join(',')],
  queryFn: async () => {
    if (productIds.length === 0) return [];
    // Chunk product IDs and paginate to bypass the default 1000-row Supabase limit
    const chunkSize = 100;
    const pageSize = 1000;
    const all: ProductVariation[] = [];
    for (let i = 0; i < productIds.length; i += chunkSize) {
      const chunk = productIds.slice(i, i + chunkSize);
      let from = 0;
      // Loop pages until fewer than pageSize rows are returned
      // (covers the case where a chunk has >1000 variations)
      while (true) {
        const { data, error } = await supabase
          .from('product_variations')
          .select('*')
          .in('product_id', chunk)
          .range(from, from + pageSize - 1);
        if (error) throw error;
        const rows = (data || []) as ProductVariation[];
        all.push(...rows);
        if (rows.length < pageSize) break;
        from += pageSize;
      }
    }
    return all;
  },
  enabled: productIds.length > 0,
});

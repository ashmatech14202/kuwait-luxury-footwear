import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface DbProductType {
  id: string;
  name: string;
  name_ar: string;
  slug: string;
  has_sizes: boolean;
  has_colors: boolean;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface DbProductTypeInsert {
  name: string;
  name_ar?: string;
  slug: string;
  has_sizes?: boolean;
  has_colors?: boolean;
  is_active?: boolean;
  sort_order?: number;
}

export const useProductTypes = () => useQuery({
  queryKey: ['product_types'],
  queryFn: async () => {
    const { data, error } = await supabase
      .from('product_types')
      .select('*')
      .order('sort_order', { ascending: true });
    if (error) throw error;
    return data as DbProductType[];
  },
});

export const useActiveProductTypes = () => useQuery({
  queryKey: ['product_types', 'active'],
  queryFn: async () => {
    const { data, error } = await supabase
      .from('product_types')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true });
    if (error) throw error;
    return data as DbProductType[];
  },
});

export const useAddProductType = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: DbProductTypeInsert) => {
      const { data, error } = await supabase.from('product_types').insert(payload).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['product_types'] }),
  });
};

export const useUpdateProductType = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<DbProductType> & { id: string }) => {
      const { data, error } = await supabase.from('product_types').update(updates).eq('id', id).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['product_types'] }),
  });
};

export const useDeleteProductType = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('product_types').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['product_types'] });
      qc.invalidateQueries({ queryKey: ['products'] });
    },
  });
};

export const slugifyType = (value: string) =>
  value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

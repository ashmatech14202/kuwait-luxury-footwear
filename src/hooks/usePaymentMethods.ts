import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface PaymentMethod {
  id: string;
  name: string;
  name_ar: string;
  instructions: string;
  instructions_ar: string;
  account_details: string;
  is_cod: boolean;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export const usePaymentMethods = (activeOnly = false) => useQuery({
  queryKey: ['payment_methods', activeOnly],
  queryFn: async () => {
    let q = (supabase.from('payment_methods') as any).select('*').order('sort_order', { ascending: true });
    if (activeOnly) q = q.eq('is_active', true);
    const { data, error } = await q;
    if (error) throw error;
    return data as PaymentMethod[];
  },
});

export const useAddPaymentMethod = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (m: Omit<PaymentMethod, 'id' | 'created_at' | 'updated_at'>) => {
      const { error } = await (supabase.from('payment_methods') as any).insert(m);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['payment_methods'] }),
  });
};

export const useUpdatePaymentMethod = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<PaymentMethod> & { id: string }) => {
      const { error } = await (supabase.from('payment_methods') as any).update(updates).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['payment_methods'] }),
  });
};

export const useDeletePaymentMethod = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase.from('payment_methods') as any).delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['payment_methods'] }),
  });
};

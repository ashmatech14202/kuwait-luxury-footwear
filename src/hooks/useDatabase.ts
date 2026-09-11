import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { sendOrderStatusWhatsApp } from '@/lib/auto-whatsapp';
import { fetchAllRows } from '@/lib/fetch-all';

export type DbProduct = Database['public']['Tables']['products']['Row'];
export type DbProductInsert = Database['public']['Tables']['products']['Insert'];
export type DbOrder = Database['public']['Tables']['orders']['Row'];
export type DbOrderInsert = Database['public']['Tables']['orders']['Insert'];
export type DbCoupon = Database['public']['Tables']['coupons']['Row'];
export type DbCouponInsert = Database['public']['Tables']['coupons']['Insert'];
export type DbBanner = Database['public']['Tables']['banners']['Row'];
export type DbBannerInsert = Database['public']['Tables']['banners']['Insert'];
export type DbSettings = Database['public']['Tables']['site_settings']['Row'];

// ==================== PRODUCTS ====================
export const useProducts = () => useQuery({
  queryKey: ['products'],
  queryFn: async () => {
    return await fetchAllRows<DbProduct>((from, to) =>
      supabase.from('products').select('*').order('created_at', { ascending: false }).range(from, to)
    );
  },
});

export const useActiveProducts = () => useQuery({
  queryKey: ['products', 'active'],
  queryFn: async () => {
    return await fetchAllRows<DbProduct>((from, to) =>
      supabase.from('products').select('*').eq('is_active', true).order('created_at', { ascending: false }).range(from, to)
    );
  },
});

export const useProduct = (id: string) => useQuery({
  queryKey: ['products', id],
  queryFn: async () => {
    const { data, error } = await supabase.from('products').select('*').eq('id', id).single();
    if (error) throw error;
    return data as DbProduct;
  },
  enabled: !!id,
});

export const useAddProduct = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (product: DbProductInsert) => {
      const { data, error } = await supabase.from('products').insert(product).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['products'] }),
  });
};

export const useUpdateProduct = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<DbProduct> & { id: string }) => {
      const { data, error } = await supabase.from('products').update(updates).eq('id', id).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['products'] }),
  });
};

export const useDeleteProduct = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('products').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['products'] }),
  });
};

// ==================== ORDERS ====================
export const useOrders = () => useQuery({
  queryKey: ['orders'],
  queryFn: async () => {
    return await fetchAllRows<DbOrder>((from, to) =>
      supabase.from('orders').select('*').order('created_at', { ascending: false }).range(from, to)
    );
  },
  staleTime: 60_000,
  gcTime: 10 * 60_000,
  refetchOnWindowFocus: false,
});

export const useAddOrder = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (order: DbOrderInsert) => {
      // Generate the id client-side so guest checkout still knows its order row
      // (guests may insert orders but are not allowed to read them back).
      const payload = { id: (order as any).id || crypto.randomUUID(), ...order } as DbOrderInsert;
      const { data: { session } } = await supabase.auth.getSession();
      let row: any = payload;
      if (session) {
        const { data, error } = await supabase.from('orders').insert(payload).select().single();
        if (error) throw error;
        row = data;
      } else {
        const { error } = await supabase.from('orders').insert(payload);
        if (error) throw error;
      }
      // Fire auto WhatsApp for initial status (pending/confirmed)
      sendOrderStatusWhatsApp(row as any, (row as any).status || 'pending');
      return row;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['orders'] });
      qc.invalidateQueries({ queryKey: ['products'] });
      qc.invalidateQueries({ queryKey: ['product-variations'] });
    },
  });
};

export const useUpdateOrder = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<DbOrder> & { id: string }) => {
      // Fetch previous status to detect change
      const { data: prev } = await supabase.from('orders').select('status').eq('id', id).maybeSingle();
      const { data, error } = await supabase.from('orders').update(updates).eq('id', id).select().single();
      if (error) throw error;
      if (updates.status && prev?.status !== updates.status) {
        sendOrderStatusWhatsApp(data as any, updates.status);
      }
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['orders'] });
      qc.invalidateQueries({ queryKey: ['products'] });
      qc.invalidateQueries({ queryKey: ['product-variations'] });
    },
  });
};

export const useUpdateOrderStatus = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { data: { user } } = await supabase.auth.getUser();
      const email = user?.email ?? null;
      const patch: Record<string, any> = { status, status_updated_by_email: email };
      if (status === 'delivered') {
        patch.delivered_by_email = email;
        patch.delivered_at = new Date().toISOString();
      }
      const { data, error } = await supabase.from('orders').update(patch as any).eq('id', id).select().single();
      if (error) throw error;
      sendOrderStatusWhatsApp(data as any, status);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['orders'] });
      qc.invalidateQueries({ queryKey: ['products'] });
      qc.invalidateQueries({ queryKey: ['product-variations'] });
    },
  });
};

export const useDeleteOrder = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('orders').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['orders'] });
      qc.invalidateQueries({ queryKey: ['products'] });
      qc.invalidateQueries({ queryKey: ['product-variations'] });
    },
  });
};
export const useCoupons = () => useQuery({
  queryKey: ['coupons'],
  queryFn: async () => {
    return await fetchAllRows<DbCoupon>((from, to) =>
      supabase.from('coupons').select('*').order('created_at', { ascending: false }).range(from, to)
    );
  },
});

export const useAddCoupon = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (coupon: DbCouponInsert) => {
      const { data, error } = await supabase.from('coupons').insert(coupon).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['coupons'] }),
  });
};

export const useUpdateCoupon = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<DbCoupon> & { id: string }) => {
      const { error } = await supabase.from('coupons').update(updates).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['coupons'] }),
  });
};

export const useDeleteCoupon = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('coupons').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['coupons'] }),
  });
};

// ==================== BANNERS ====================
export const useBanners = () => useQuery({
  queryKey: ['banners'],
  queryFn: async () => {
    const { data, error } = await supabase.from('banners').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    return data as DbBanner[];
  },
});

export const useActiveBanners = () => useQuery({
  queryKey: ['banners', 'active'],
  queryFn: async () => {
    const { data, error } = await supabase.from('banners').select('*').eq('is_active', true).order('created_at', { ascending: false });
    if (error) throw error;
    return data as DbBanner[];
  },
});

export const useAddBanner = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (banner: DbBannerInsert) => {
      const { data, error } = await supabase.from('banners').insert(banner).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['banners'] }),
  });
};

export const useUpdateBanner = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<DbBanner> & { id: string }) => {
      const { error } = await supabase.from('banners').update(updates).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['banners'] }),
  });
};

export const useDeleteBanner = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('banners').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['banners'] }),
  });
};

// ==================== SETTINGS ====================
export const useSettings = () => useQuery({
  queryKey: ['settings'],
  queryFn: async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (session) {
      const { data, error } = await supabase.from('site_settings').select('*').limit(1).single();
      if (!error) return data as DbSettings;
    }
    // Storefront: read the public view (no API tokens/secrets exposed)
    const { data, error } = await (supabase.from('public_site_settings' as any) as any)
      .select('*').limit(1).single();
    if (error) throw error;
    return data as DbSettings;
  },
});

export const useUpdateSettings = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (updates: Partial<DbSettings>) => {
      const { data: existing } = await supabase.from('site_settings').select('id').limit(1).single();
      if (!existing) throw new Error('No settings row');
      const { error } = await supabase.from('site_settings').update(updates).eq('id', existing.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['settings'] }),
  });
};

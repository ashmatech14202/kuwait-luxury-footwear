import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { fetchAllRows } from '@/lib/fetch-all';

export const useBestSellerIds = (days: number = 90, limit: number = 8) => {
  return useQuery({
    queryKey: ['best-seller-ids', days, limit],
    queryFn: async () => {
      const since = new Date();
      since.setDate(since.getDate() - days);
      const data = await fetchAllRows<{ items: any }>((from, to) =>
        supabase
          .from('orders')
          .select('items')
          .neq('status', 'cancelled')
          .gte('created_at', since.toISOString())
          .range(from, to)
      );

      const counts = new Map<string, number>();
      const namesCounts = new Map<string, number>();
      for (const o of data || []) {
        const items = Array.isArray(o.items) ? o.items : [];
        for (const it of items as any[]) {
          const qty = Number(it.quantity) || 0;
          if (qty <= 0) continue;
          const pid = it.productId || it.product_id;
          if (pid) counts.set(pid, (counts.get(pid) || 0) + qty);
          else {
            const n = String(it.productName || it.product_name || it.name || '').trim().toLowerCase();
            if (n) namesCounts.set(n, (namesCounts.get(n) || 0) + qty);
          }
        }
      }
      return {
        ids: Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([id]) => id),
        names: Array.from(namesCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([n]) => n),
      };
    },
    staleTime: 5 * 60 * 1000,
  });
};

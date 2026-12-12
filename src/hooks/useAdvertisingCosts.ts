import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { fetchAllRows } from '@/lib/fetch-all';
import type { Database } from '@/integrations/supabase/types';

export type AdvertisingCostEntry = Database['public']['Tables']['advertising_cost_entries']['Row'];
export const useAdvertisingCosts = () => useQuery({
  queryKey: ['advertising-costs'],
  queryFn: () => fetchAllRows<AdvertisingCostEntry>((from, to) =>
    supabase.from('advertising_cost_entries').select('*').order('entry_date', { ascending: false }).order('created_at', { ascending: false }).order('id').range(from, to)),
});
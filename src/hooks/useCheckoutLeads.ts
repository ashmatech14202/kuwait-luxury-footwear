import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { fetchAllRows } from '@/lib/fetch-all';
import { useRef, useCallback } from 'react';
import { getAttribution } from '@/lib/attribution';

export interface CheckoutLead {
  id: string;
  session_id: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  shipping_address: string;
  area: string;
  notes: string;
  cart_items: any[];
  cart_total: number;
  status: string;
  contacted: boolean;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  fbclid: string | null;
  created_at: string;
  updated_at: string;
}

// Generate a session ID per checkout visit
const getSessionId = () => {
  let sid = sessionStorage.getItem('checkout_session_id');
  if (!sid) {
    sid = `ses_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    sessionStorage.setItem('checkout_session_id', sid);
  }
  return sid;
};

export const clearCheckoutSession = () => {
  sessionStorage.removeItem('checkout_session_id');
};

// ==================== AUTO-SAVE HOOK ====================
export const useCheckoutLeadAutoSave = () => {
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedRef = useRef(false);
  const completedRef = useRef(false);

  const save = useCallback((data: {
    name: string;
    phone: string;
    email: string;
    address: string;
    area: string;
    notes: string;
    cartItems: any[];
    cartTotal: number;
  }) => {
    // Order already placed for this session — never re-create a pending lead
    if (completedRef.current) return;
    // Only trigger if phone has at least 8 chars
    if (data.phone.replace(/\D/g, '').length < 8) return;

    if (debounceRef.current) clearTimeout(debounceRef.current);

    debounceRef.current = setTimeout(async () => {
      if (completedRef.current) return;

      const sessionId = getSessionId();
      const attr = getAttribution();
      const payload = {
        session_id: sessionId,
        customer_name: data.name,
        customer_phone: data.phone,
        customer_email: data.email,
        shipping_address: data.address,
        area: data.area,
        notes: data.notes,
        cart_items: data.cartItems,
        cart_total: data.cartTotal,
        status: 'pending_checkout',
        utm_source: attr?.utm_source || null,
        utm_medium: attr?.utm_medium || null,
        utm_campaign: attr?.utm_campaign || null,
        fbclid: attr?.fbclid || null,
      };

      try {
        // Leads are not readable by visitors (admin/staff only), so try an
        // update first and fall back to insert when no row matched.
        const { count, error: updErr } = await supabase
          .from('checkout_leads')
          .update(payload, { count: 'exact' })
          .eq('session_id', sessionId);

        if (updErr || !count) {
          const { error } = await supabase.from('checkout_leads').insert(payload);
          if (error && !savedRef.current) console.error('Lead insert error:', error);
        }
        savedRef.current = true;
      } catch (err) {
        console.error('Lead save error:', err);
      }
    }, 1500);
  }, []);

  const markCompleted = useCallback(async (phone?: string) => {
    // Stop any pending debounced save from re-creating a pending lead
    completedRef.current = true;
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }

    const sessionId = getSessionId();
    try {
      await supabase.from('checkout_leads')
        .update({ status: 'completed' })
        .eq('session_id', sessionId);

      // Fallback: same visitor may have older pending rows (new session id, reload, etc.)
      const digits = (phone || '').replace(/\D/g, '');
      if (digits.length >= 8) {
        await supabase.from('checkout_leads')
          .update({ status: 'completed' })
          .eq('customer_phone', phone as string)
          .neq('status', 'completed');
      }
      clearCheckoutSession();
    } catch {
      // Silent
    }
  }, []);


  return { save, markCompleted };
};

// ==================== ADMIN HOOKS ====================
export const useCheckoutLeads = () => useQuery({
  queryKey: ['checkout_leads'],
  queryFn: async () => {
    return await fetchAllRows<CheckoutLead>((from, to) =>
      supabase.from('checkout_leads').select('*').order('updated_at', { ascending: false }).range(from, to)
    );
  },
});

export const useUpdateCheckoutLead = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<CheckoutLead> & { id: string }) => {
      const { error } = await supabase.from('checkout_leads').update(updates).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['checkout_leads'] }),
  });
};

export const useDeleteCheckoutLead = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('checkout_leads').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['checkout_leads'] }),
  });
};

CREATE TABLE public.advertising_cost_entries (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 entry_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Kuwait')::date,
 amount_kwd numeric(14,3),
 kind text NOT NULL DEFAULT 'expense' CHECK (kind IN ('expense','opening')),
 note text,
 legacy_amount_usd numeric,
 created_by uuid,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((kind = 'opening' AND (amount_kwd IS NULL OR amount_kwd >= 0)) OR (kind = 'expense' AND amount_kwd > 0))
);
GRANT SELECT, INSERT, UPDATE ON public.advertising_cost_entries TO authenticated;
GRANT ALL ON public.advertising_cost_entries TO service_role;
ALTER TABLE public.advertising_cost_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authorized users read advertising costs" ON public.advertising_cost_entries FOR SELECT TO authenticated USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)) OR (SELECT public.has_staff_permission((SELECT auth.uid()), 'dashboard')) OR (SELECT public.has_staff_permission((SELECT auth.uid()), 'analytics')));
CREATE POLICY "Admins append advertising costs" ON public.advertising_cost_entries FOR INSERT TO authenticated WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)) AND kind = 'expense' AND legacy_amount_usd IS NULL AND created_by = (SELECT auth.uid()));
CREATE POLICY "Admins set converted opening balance" ON public.advertising_cost_entries FOR UPDATE TO authenticated USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)) AND kind = 'opening' AND amount_kwd IS NULL) WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)) AND kind = 'opening' AND amount_kwd IS NOT NULL);
CREATE UNIQUE INDEX advertising_cost_single_opening ON public.advertising_cost_entries (kind) WHERE kind = 'opening';
CREATE INDEX advertising_cost_date_idx ON public.advertising_cost_entries (entry_date DESC, created_at DESC);
INSERT INTO public.advertising_cost_entries (kind, amount_kwd, legacy_amount_usd, note) SELECT 'opening', CASE WHEN COALESCE(promotion_cost_usd,0) = 0 THEN 0 ELSE NULL END, promotion_cost_usd, 'Previous Settings total; exact KD opening balance required' FROM public.site_settings ORDER BY created_at LIMIT 1;
COMMENT ON COLUMN public.site_settings.promotion_cost_usd IS 'DEPRECATED: retained as historical USD total; advertising_cost_entries holds the KD ledger.';
COMMENT ON TABLE public.monthly_marketing_costs IS 'DEPRECATED: retained historical monthly USD reports; advertising_cost_entries holds dated KD additions. Do not add these older monthly amounts to the opening Settings total.';
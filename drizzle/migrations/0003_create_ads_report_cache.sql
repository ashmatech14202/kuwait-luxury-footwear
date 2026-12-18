CREATE TABLE public.ads_report_cache (
  cache_key text PRIMARY KEY,
  payload jsonb NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.ads_report_cache TO service_role;
ALTER TABLE public.ads_report_cache ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.ads_report_cache IS 'Short-lived cache of Meta ads reports; reached only by the meta-ads-report function (no client policies on purpose).';
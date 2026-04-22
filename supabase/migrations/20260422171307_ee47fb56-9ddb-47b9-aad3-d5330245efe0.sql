-- Many-to-many product/category join table
CREATE TABLE IF NOT EXISTS public.product_categories (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_id, category_id)
);

CREATE INDEX IF NOT EXISTS idx_product_categories_product ON public.product_categories(product_id);
CREATE INDEX IF NOT EXISTS idx_product_categories_category ON public.product_categories(category_id);

ALTER TABLE public.product_categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Product categories viewable by everyone"
  ON public.product_categories FOR SELECT USING (true);

CREATE POLICY "Product categories insertable by anyone"
  ON public.product_categories FOR INSERT WITH CHECK (true);

CREATE POLICY "Product categories deletable by anyone"
  ON public.product_categories FOR DELETE USING (true);

-- Backfill: link each existing product to the matching category by slug
INSERT INTO public.product_categories (product_id, category_id)
SELECT p.id, c.id
FROM public.products p
JOIN public.categories c ON c.slug = p.category
ON CONFLICT (product_id, category_id) DO NOTHING;
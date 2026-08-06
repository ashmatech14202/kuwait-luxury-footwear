CREATE TABLE public.product_types (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL,
  name_ar text NOT NULL DEFAULT '',
  slug text NOT NULL UNIQUE,
  has_sizes boolean NOT NULL DEFAULT false,
  has_colors boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT SELECT ON public.product_types TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.product_types TO authenticated;
GRANT ALL ON public.product_types TO service_role;

ALTER TABLE public.product_types ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view product types"
ON public.product_types FOR SELECT
USING (true);

CREATE POLICY "Admins and product staff can manage product types"
ON public.product_types FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'::app_role) OR public.has_staff_permission(auth.uid(), 'products'))
WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role) OR public.has_staff_permission(auth.uid(), 'products'));

CREATE TRIGGER update_product_types_updated_at
BEFORE UPDATE ON public.product_types
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.product_types (name, name_ar, slug, has_sizes, has_colors, sort_order) VALUES
  ('Shoes', 'أحذية', 'shoes', true, true, 1),
  ('Watches', 'ساعات', 'watches', false, true, 2),
  ('Bags', 'حقائب', 'bags', false, true, 3),
  ('Perfumes', 'عطور', 'perfumes', false, false, 4),
  ('Sunglasses', 'نظارات شمسية', 'sunglasses', false, true, 5);

ALTER TABLE public.products
  ADD COLUMN product_type_id uuid REFERENCES public.product_types(id) ON DELETE SET NULL;

UPDATE public.products
SET product_type_id = (SELECT id FROM public.product_types WHERE slug = 'shoes')
WHERE product_type_id IS NULL;

CREATE INDEX idx_products_product_type_id ON public.products(product_type_id);
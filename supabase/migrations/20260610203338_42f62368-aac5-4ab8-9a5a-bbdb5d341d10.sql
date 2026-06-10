CREATE TABLE public.salary_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  period_month DATE NOT NULL,
  amount NUMERIC(12,3) NOT NULL DEFAULT 0,
  bonus NUMERIC(12,3) NOT NULL DEFAULT 0,
  deduction NUMERIC(12,3) NOT NULL DEFAULT 0,
  net_amount NUMERIC(12,3) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  payment_method TEXT,
  paid_at TIMESTAMPTZ,
  notes TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (employee_id, period_month)
);

CREATE INDEX idx_salary_payments_period ON public.salary_payments(period_month);
CREATE INDEX idx_salary_payments_employee ON public.salary_payments(employee_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.salary_payments TO authenticated;
GRANT ALL ON public.salary_payments TO service_role;

ALTER TABLE public.salary_payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage salary payments"
ON public.salary_payments
FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER update_salary_payments_updated_at
BEFORE UPDATE ON public.salary_payments
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
-- Add driver contact columns to orders table
ALTER TABLE public.orders
ADD COLUMN driver_name text DEFAULT ''::text,
ADD COLUMN driver_phone text DEFAULT ''::text;


CREATE POLICY "wa-media admins all" ON storage.objects
  FOR ALL TO authenticated
  USING (
    bucket_id = 'whatsapp-media' AND (
      public.has_role(auth.uid(), 'admin') OR public.has_staff_permission(auth.uid(), 'bulk_whatsapp')
    )
  )
  WITH CHECK (
    bucket_id = 'whatsapp-media' AND (
      public.has_role(auth.uid(), 'admin') OR public.has_staff_permission(auth.uid(), 'bulk_whatsapp')
    )
  );

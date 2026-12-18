DROP POLICY comments_public_read ON public.comments;

CREATE POLICY comments_authenticated_read ON public.comments
  FOR SELECT
  TO authenticated
  USING (
    user_id = (select auth.uid())
    OR private.has_role((select auth.uid()), 'owner'::public.app_role)
    OR private.has_role((select auth.uid()), 'admin'::public.app_role)
  );

REVOKE SELECT ON public.comments FROM anon;
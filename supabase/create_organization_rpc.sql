-- Fix: organization + owner-membership creation must be atomic.
--
-- Problem this solves:
--   The client used to do `insert into organizations ... .select().single()`,
--   but the organizations SELECT policy only allows reading an org you are
--   already a member of. At insert time the user has no membership yet (the
--   membership row needs the new org id), so the RETURNING select is filtered
--   out by RLS and `.single()` fails with PGRST116 -- leaving an orphaned org
--   and a failed signup.
--
-- This SECURITY DEFINER function creates the org and the owner membership in a
-- single transaction, bypassing the read-back problem, and de-duplicates the
-- slug so two orgs with the same name can both sign up.
--
-- Run in the Supabase SQL editor:
--   https://supabase.com/dashboard/project/dobimlodgszkjmcoyamj/sql/new

CREATE OR REPLACE FUNCTION create_organization(org_name text, org_plan text)
RETURNS organizations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_org organizations;
  base_slug text;
  final_slug text;
  n int := 0;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Reuse an existing membership's org if this user already owns/belongs to one
  -- (guards against duplicate creation on repeated SIGNED_IN events).
  SELECT o.* INTO new_org
  FROM organizations o
  JOIN organization_members m ON m.org_id = o.id
  WHERE m.user_id = auth.uid()
  LIMIT 1;

  IF FOUND THEN
    RETURN new_org;
  END IF;

  -- Build a URL-safe, unique slug from the org name.
  base_slug := regexp_replace(lower(org_name), '[^a-z0-9]+', '-', 'g');
  base_slug := trim(both '-' from base_slug);
  IF base_slug = '' THEN
    base_slug := 'org';
  END IF;

  final_slug := base_slug;
  WHILE EXISTS (SELECT 1 FROM organizations WHERE slug = final_slug) LOOP
    n := n + 1;
    final_slug := base_slug || '-' || n;
  END LOOP;

  INSERT INTO organizations (name, slug, plan, seat_limit, status)
  VALUES (
    org_name,
    final_slug,
    CASE WHEN org_plan = 'starter' THEN 'starter' ELSE 'free' END,
    CASE WHEN org_plan = 'starter' THEN 25 ELSE 5 END,
    'active'
  )
  RETURNING * INTO new_org;

  INSERT INTO organization_members (org_id, user_id, role, status)
  VALUES (new_org.id, auth.uid(), 'owner', 'active');

  RETURN new_org;
END;
$$;

-- Allow signed-in users to call it.
REVOKE ALL ON FUNCTION create_organization(text, text) FROM public;
GRANT EXECUTE ON FUNCTION create_organization(text, text) TO authenticated;

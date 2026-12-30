-- Global admin: one or more platform owners who can see and manage every company.
--
-- Run AFTER supabase/security_hardening.sql and supabase/employee_portal.sql.
-- Safe to re-run.
--
-- How access works:
--   * platform_admins lists who is a global admin. Nobody can read or change it
--     through the API; it is only edited in the Supabase SQL editor.
--   * The admin page never reads other companies' tables directly. It calls the
--     admin_* functions below, and each one checks platform_admins first.
--     The existing per-company policies are not widened.
--   * Deactivating a company (status other than 'active') blocks its people from
--     employees, assignments, mandatory training and readiness data. Nothing is
--     deleted, and setting it back to 'active' restores everything.

BEGIN;

-- ---------------------------------------------------------------------------
-- Who is a global admin, and what they changed
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.platform_admins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.platform_admins FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS public.platform_admin_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  admin_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  org_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL,
  before jsonb NOT NULL,
  after jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.platform_admin_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.platform_admin_log FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.is_platform_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (SELECT 1 FROM platform_admins WHERE user_id = auth.uid());
$$;

-- ---------------------------------------------------------------------------
-- Every company, with the rows needed to work out seats and progress.
-- Raw assignment rows are returned so the page can use the same
-- outstanding/due/overdue logic as the company dashboard.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_list_organizations()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
BEGIN
  IF NOT is_platform_admin() THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;

  RETURN (
    SELECT coalesce(jsonb_agg(
      to_jsonb(o) || jsonb_build_object(
        'owner_email', (
          SELECT u.email FROM organization_members m JOIN auth.users u ON u.id = m.user_id
          WHERE m.org_id = o.id AND m.role = 'owner' ORDER BY m.created_at LIMIT 1
        ),
        'employees', (
          SELECT coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'status', e.status)), '[]')
          FROM employees e WHERE e.org_id = o.id
        ),
        'assignments', (
          SELECT coalesce(jsonb_agg(jsonb_build_object(
            'id', a.id, 'employee_id', a.employee_id, 'status', a.status, 'due_date', a.due_date
          )), '[]')
          FROM training_assignments a WHERE a.org_id = o.id
        )
      ) ORDER BY o.name
    ), '[]')
    FROM organizations o
  );
END;
$$;

-- One company with its admins, employees and their training.
CREATE OR REPLACE FUNCTION public.admin_get_organization(target_org uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
BEGIN
  IF NOT is_platform_admin() THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;

  RETURN (
    SELECT jsonb_build_object(
      'organization', to_jsonb(o),
      'members', (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
          'id', m.id, 'email', u.email, 'role', m.role, 'status', m.status,
          'last_sign_in_at', u.last_sign_in_at
        ) ORDER BY m.created_at), '[]')
        FROM organization_members m JOIN auth.users u ON u.id = m.user_id
        WHERE m.org_id = o.id
      ),
      'employees', (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
          'id', e.id, 'first_name', e.first_name, 'last_name', e.last_name, 'email', e.email,
          'department', e.department, 'job_title', e.job_title, 'status', e.status,
          'has_login', e.user_id IS NOT NULL
        ) ORDER BY e.last_name, e.first_name), '[]')
        FROM employees e WHERE e.org_id = o.id
      ),
      'assignments', (
        SELECT coalesce(jsonb_agg(jsonb_build_object(
          'id', a.id, 'employee_id', a.employee_id, 'status', a.status, 'due_date', a.due_date,
          'completed_at', a.completed_at, 'training_title', t.title
        ) ORDER BY a.due_date), '[]')
        FROM training_assignments a JOIN training_catalog t ON t.id = a.training_id
        WHERE a.org_id = o.id
      )
    )
    FROM organizations o WHERE o.id = target_org
  );
END;
$$;

-- Change plan, seat limit and status together, and keep a record of it.
CREATE OR REPLACE FUNCTION public.admin_update_organization(
  target_org uuid, new_plan text, new_seat_limit integer, new_status text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  old organizations;
BEGIN
  IF NOT is_platform_admin() THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;
  IF new_plan IS NULL OR new_plan NOT IN ('free', 'starter', 'premium') THEN
    RAISE EXCEPTION 'Unknown plan';
  END IF;
  IF new_status IS NULL OR new_status NOT IN ('active', 'inactive', 'suspended') THEN
    RAISE EXCEPTION 'Unknown status';
  END IF;
  IF new_seat_limit IS NULL OR new_seat_limit < 1 OR new_seat_limit > 100000 THEN
    RAISE EXCEPTION 'Seat limit must be between 1 and 100000';
  END IF;

  SELECT * INTO old FROM organizations WHERE id = target_org FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Company not found';
  END IF;

  UPDATE organizations
  SET plan = new_plan, seat_limit = new_seat_limit, status = new_status, updated_at = now()
  WHERE id = target_org;

  INSERT INTO platform_admin_log (admin_id, org_id, before, after) VALUES (
    auth.uid(), target_org,
    jsonb_build_object('plan', old.plan, 'seat_limit', old.seat_limit, 'status', old.status),
    jsonb_build_object('plan', new_plan, 'seat_limit', new_seat_limit, 'status', new_status)
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- Make "deactivated" mean something. Restrictive policies are ANDed with the
-- existing ones, so they can only take access away.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.org_is_active(target_org uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (SELECT 1 FROM organizations WHERE id = target_org AND status = 'active');
$$;

DROP POLICY IF EXISTS "Company must be active" ON employees;
CREATE POLICY "Company must be active" ON employees AS RESTRICTIVE
  FOR ALL USING (org_is_active(org_id)) WITH CHECK (org_is_active(org_id));
DROP POLICY IF EXISTS "Company must be active" ON training_assignments;
CREATE POLICY "Company must be active" ON training_assignments AS RESTRICTIVE
  FOR ALL USING (org_is_active(org_id)) WITH CHECK (org_is_active(org_id));
DROP POLICY IF EXISTS "Company must be active" ON org_mandatory_training;
CREATE POLICY "Company must be active" ON org_mandatory_training AS RESTRICTIVE
  FOR ALL USING (org_is_active(org_id)) WITH CHECK (org_is_active(org_id));
DROP POLICY IF EXISTS "Company must be active" ON readiness_events;
CREATE POLICY "Company must be active" ON readiness_events AS RESTRICTIVE
  FOR ALL USING (org_is_active(org_id)) WITH CHECK (org_is_active(org_id));

REVOKE ALL ON FUNCTION public.is_platform_admin() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_list_organizations() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_get_organization(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_update_organization(uuid, text, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_platform_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_organizations() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_organization(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_organization(uuid, text, integer, text) TO authenticated;
-- The policies above run as the caller, signed in or not.
GRANT EXECUTE ON FUNCTION public.org_is_active(uuid) TO anon, authenticated;

COMMIT;

-- ---------------------------------------------------------------------------
-- Then name the global admin (replace the address; the account must exist and
-- have a confirmed email). To remove someone, delete their row.
-- ---------------------------------------------------------------------------
-- INSERT INTO platform_admins (user_id)
-- SELECT id FROM auth.users
-- WHERE lower(email) = lower('owner@example.com') AND email_confirmed_at IS NOT NULL
-- ON CONFLICT DO NOTHING;

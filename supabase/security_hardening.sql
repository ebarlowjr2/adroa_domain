-- Security hardening for the company portal (organizations, members, employees, training).
--
-- Run AFTER the create_organization RPC frontend change (PR #10) is deployed:
-- this removes the direct INSERT access on organizations / organization_members
-- that the old signup code relied on. Org creation now only happens through
-- public.create_organization().
--
-- What this fixes:
--   1. Any signed-in user could insert themselves as 'owner' of ANY organization
--      (open INSERT policy on organization_members) and then read its employees.
--   2. Roles were only enforced in the UI: an 'employee' member could create,
--      edit and delete employees, assignments and mandatory training.
--   3. Any member could UPDATE their organization, including plan and seat_limit.
--   4. Any signed-in user could insert into the global training catalog.
--   5. get_user_org_ids(uid) could be called by anyone (even signed out) for any uid.
--
-- Safe to re-run.

BEGIN;

-- ---------------------------------------------------------------------------
-- Helper functions
-- ---------------------------------------------------------------------------

-- Org ids the CURRENT user actively belongs to. The uid argument is kept so the
-- existing policies keep working, but it only ever answers for auth.uid().
CREATE OR REPLACE FUNCTION public.get_user_org_ids(uid uuid)
RETURNS SETOF uuid
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT org_id FROM organization_members
  WHERE user_id = uid
    AND uid = auth.uid()
    AND status = 'active';
$$;

-- Org ids where the current user is an active owner or admin
-- (matches the UI's useIsAdmin()).
CREATE OR REPLACE FUNCTION public.get_user_admin_org_ids()
RETURNS SETOF uuid
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT org_id FROM organization_members
  WHERE user_id = auth.uid()
    AND status = 'active'
    AND role IN ('owner', 'admin');
$$;

REVOKE ALL ON FUNCTION public.get_user_org_ids(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_user_org_ids(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.get_user_admin_org_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_user_admin_org_ids() TO authenticated;
REVOKE ALL ON FUNCTION public.create_organization(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_organization(text, text) TO authenticated;

-- ---------------------------------------------------------------------------
-- organizations
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Authenticated users can create organizations" ON organizations;
DROP POLICY IF EXISTS "Owners can update their organization" ON organizations;

-- Only admins may update, and only the display name. plan / seat_limit / status
-- are billing fields and must be changed server-side (service role).
CREATE POLICY "Admins can update their organization" ON organizations
  FOR UPDATE USING (id IN (SELECT get_user_admin_org_ids()))
  WITH CHECK (id IN (SELECT get_user_admin_org_ids()));

REVOKE INSERT, UPDATE, DELETE ON organizations FROM anon, authenticated;
GRANT UPDATE (name, updated_at) ON organizations TO authenticated;

-- ---------------------------------------------------------------------------
-- organization_members
-- ---------------------------------------------------------------------------
-- Memberships are created only by create_organization() (SECURITY DEFINER).
DROP POLICY IF EXISTS "Authenticated users can create memberships" ON organization_members;
REVOKE INSERT, UPDATE, DELETE ON organization_members FROM anon;

-- ---------------------------------------------------------------------------
-- employees: members can view, admins can change
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Org admins can insert employees" ON employees;
DROP POLICY IF EXISTS "Org admins can update employees" ON employees;
DROP POLICY IF EXISTS "Org admins can delete employees" ON employees;

CREATE POLICY "Org admins can insert employees" ON employees
  FOR INSERT WITH CHECK (org_id IN (SELECT get_user_admin_org_ids()));
CREATE POLICY "Org admins can update employees" ON employees
  FOR UPDATE USING (org_id IN (SELECT get_user_admin_org_ids()))
  WITH CHECK (org_id IN (SELECT get_user_admin_org_ids()));
CREATE POLICY "Org admins can delete employees" ON employees
  FOR DELETE USING (org_id IN (SELECT get_user_admin_org_ids()));

-- Enforce the seat limit in the database, not just in the browser.
CREATE OR REPLACE FUNCTION public.enforce_employee_seat_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  active_count int;
  max_seats int;
BEGIN
  IF NEW.status <> 'active' THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'active' AND OLD.org_id = NEW.org_id THEN
    RETURN NEW;
  END IF;

  SELECT seat_limit INTO max_seats FROM organizations WHERE id = NEW.org_id FOR UPDATE;
  SELECT count(*) INTO active_count FROM employees
  WHERE org_id = NEW.org_id AND status = 'active' AND id <> NEW.id;

  IF active_count >= max_seats THEN
    RAISE EXCEPTION 'Seat limit reached (%). Upgrade your plan to add more employees.', max_seats;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.enforce_employee_seat_limit() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS employees_seat_limit ON employees;
CREATE TRIGGER employees_seat_limit
  BEFORE INSERT OR UPDATE OF status, org_id ON employees
  FOR EACH ROW EXECUTE FUNCTION public.enforce_employee_seat_limit();

-- ---------------------------------------------------------------------------
-- training_assignments: members can view, admins can change
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Org admins can create assignments" ON training_assignments;
DROP POLICY IF EXISTS "Org admins can update assignments" ON training_assignments;
DROP POLICY IF EXISTS "Org admins can delete assignments" ON training_assignments;

-- The employee must belong to the same org as the assignment.
CREATE POLICY "Org admins can create assignments" ON training_assignments
  FOR INSERT WITH CHECK (
    org_id IN (SELECT get_user_admin_org_ids())
    AND EXISTS (SELECT 1 FROM employees e WHERE e.id = employee_id AND e.org_id = training_assignments.org_id)
  );
CREATE POLICY "Org admins can update assignments" ON training_assignments
  FOR UPDATE USING (org_id IN (SELECT get_user_admin_org_ids()))
  WITH CHECK (
    org_id IN (SELECT get_user_admin_org_ids())
    AND EXISTS (SELECT 1 FROM employees e WHERE e.id = employee_id AND e.org_id = training_assignments.org_id)
  );
CREATE POLICY "Org admins can delete assignments" ON training_assignments
  FOR DELETE USING (org_id IN (SELECT get_user_admin_org_ids()));

-- ---------------------------------------------------------------------------
-- org_mandatory_training: members can view, admins can change
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Org admins can insert mandatory training" ON org_mandatory_training;
DROP POLICY IF EXISTS "Org admins can delete mandatory training" ON org_mandatory_training;

CREATE POLICY "Org admins can insert mandatory training" ON org_mandatory_training
  FOR INSERT WITH CHECK (org_id IN (SELECT get_user_admin_org_ids()));
CREATE POLICY "Org admins can delete mandatory training" ON org_mandatory_training
  FOR DELETE USING (org_id IN (SELECT get_user_admin_org_ids()));

-- ---------------------------------------------------------------------------
-- training_catalog: global list, only org admins may add (Course Library)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Org admins can insert training catalog" ON training_catalog;
CREATE POLICY "Org admins can insert training catalog" ON training_catalog
  FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM get_user_admin_org_ids()));
REVOKE INSERT, UPDATE, DELETE ON training_catalog FROM anon;

COMMIT;

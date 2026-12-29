-- Employee portal: lets employees log in and see their own assigned training.
--
-- Run AFTER supabase/security_hardening.sql. Employees are NOT added to
-- organization_members, so they never gain the admin/member access those
-- policies grant. They only get read access to their own employee row and
-- their own assignments, through employees.user_id.
--
-- Safe to re-run.

BEGIN;

ALTER TABLE employees ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_employees_user ON employees(user_id);
-- One login per employee row per company.
CREATE UNIQUE INDEX IF NOT EXISTS uq_employees_org_user ON employees(org_id, user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_employees_email_lower ON employees(lower(email));

-- Link the signed-in user to every active employee row with their email.
-- Only for a confirmed email, so nobody can claim someone else's training by
-- signing up with an address they don't own. Returns the number of rows linked.
CREATE OR REPLACE FUNCTION public.link_employee_account()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uemail text;
  linked integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT lower(email) INTO uemail
  FROM auth.users
  WHERE id = auth.uid() AND email_confirmed_at IS NOT NULL;

  IF uemail IS NULL THEN
    RETURN 0;
  END IF;

  UPDATE employees
  SET user_id = auth.uid(), updated_at = now()
  WHERE lower(email) = uemail
    AND user_id IS NULL
    AND status = 'active';
  GET DIAGNOSTICS linked = ROW_COUNT;

  RETURN linked;
END;
$$;

REVOKE ALL ON FUNCTION public.link_employee_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.link_employee_account() TO authenticated;

-- Employees can read their own employee row(s)...
DROP POLICY IF EXISTS "Employees can view their own record" ON employees;
CREATE POLICY "Employees can view their own record" ON employees
  FOR SELECT USING (user_id = auth.uid());

-- ...and their own assignments. No insert/update/delete for employees:
-- status is set by admins and by the completion sync (service role).
DROP POLICY IF EXISTS "Employees can view their own assignments" ON training_assignments;
CREATE POLICY "Employees can view their own assignments" ON training_assignments
  FOR SELECT USING (
    employee_id IN (SELECT id FROM employees WHERE user_id = auth.uid())
  );

-- Employees can see the name of the company they train for.
DROP POLICY IF EXISTS "Employees can view their organization" ON organizations;
CREATE POLICY "Employees can view their organization" ON organizations
  FOR SELECT USING (
    id IN (SELECT org_id FROM employees WHERE user_id = auth.uid())
  );

COMMIT;

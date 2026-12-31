-- Welcome emails for employees (sent by /api/invite-employees).
--
-- Keeps a log of who was emailed, so one company can't send the same person
-- several emails in a row or use the site to send bulk mail. Only the server
-- (service role) can read it, write it or call the function.
--
-- Run AFTER supabase/platform_admin.sql. Safe to re-run.

BEGIN;

CREATE TABLE IF NOT EXISTS employee_invites (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  -- No foreign key to employees: deleting and re-adding someone must not reset the limits.
  email text NOT NULL,
  sent_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  -- SHA-256 of the token in the "set your password" link. The token itself is only in the email.
  token_hash text
);
ALTER TABLE employee_invites ADD COLUMN IF NOT EXISTS token_hash text;
CREATE INDEX IF NOT EXISTS idx_employee_invites_org ON employee_invites(org_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS uq_employee_invites_token ON employee_invites(token_hash);

ALTER TABLE employee_invites ENABLE ROW LEVEL SECURITY; -- no policies: server only
REVOKE ALL ON employee_invites FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON employee_invites TO service_role;

-- Records the emails about to be sent and returns who to send them to.
-- Leaves out anyone emailed in the last 10 minutes and anyone over the
-- company's daily limit (twice its seats, and at least 20).
-- Dropped first because CREATE OR REPLACE can't change the returned columns.
DROP FUNCTION IF EXISTS public.claim_employee_invites(uuid, uuid[]);
CREATE FUNCTION public.claim_employee_invites(p_user uuid, p_employee_ids uuid[])
RETURNS TABLE (invite_id uuid, email text, first_name text, org_name text, has_login boolean, token text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  v_org organizations%ROWTYPE;
  v_left integer;
BEGIN
  -- The row lock makes two requests at once count each other's emails.
  SELECT o.* INTO v_org
  FROM organizations o
  WHERE o.status = 'active'
    AND o.id = (SELECT e.org_id FROM employees e WHERE e.id = ANY (p_employee_ids)
                ORDER BY e.org_id LIMIT 1)
    AND EXISTS (SELECT 1 FROM organization_members m
                WHERE m.org_id = o.id AND m.user_id = p_user
                  AND m.status = 'active' AND m.role IN ('owner', 'admin'))
  FOR UPDATE OF o;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;

  SELECT greatest(20, v_org.seat_limit * 2) - count(*) INTO v_left
  FROM employee_invites i
  WHERE i.org_id = v_org.id AND i.created_at > now() - interval '1 day';

  RETURN QUERY
  WITH people AS (
    SELECT DISTINCT ON (lower(trim(e.email))) lower(trim(e.email)) AS addr, e.first_name AS fname,
           -- Two random UUIDs: 244 random bits.
           replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') AS tok
    FROM employees e
    WHERE e.id = ANY (p_employee_ids) AND e.org_id = v_org.id AND e.status = 'active'
      AND NOT EXISTS (SELECT 1 FROM employee_invites i
                      WHERE i.org_id = v_org.id AND i.email = lower(trim(e.email))
                        AND i.created_at > now() - interval '10 minutes')
    ORDER BY lower(trim(e.email))
    LIMIT greatest(v_left, 0)
  ), claimed AS (
    INSERT INTO employee_invites (org_id, email, sent_by, token_hash)
    SELECT v_org.id, p.addr, p_user, encode(sha256(p.tok::bytea), 'hex') FROM people p
    RETURNING employee_invites.id, employee_invites.email
  )
  SELECT c.id, c.email, p.fname, v_org.name,
         EXISTS (SELECT 1 FROM auth.users u
                 WHERE lower(u.email) = c.email AND u.email_confirmed_at IS NOT NULL),
         p.tok
  FROM claimed c JOIN people p ON p.addr = c.email;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_employee_invites(uuid, uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_employee_invites(uuid, uuid[]) TO service_role;

-- Who a "set your password" link belongs to. Returns nothing once the link is
-- 7 days old, or if the employee was removed, deactivated or given another address.
-- The link stops working by itself when used: the person then has a confirmed
-- login (has_login), and /api/accept-invite never touches those.
CREATE OR REPLACE FUNCTION public.get_employee_invite(p_token_hash text)
RETURNS TABLE (email text, first_name text, last_name text, org_name text, user_id uuid, has_login boolean)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT i.email, e.first_name, e.last_name, o.name, u.id, u.email_confirmed_at IS NOT NULL
  FROM employee_invites i
  JOIN organizations o ON o.id = i.org_id AND o.status = 'active'
  JOIN employees e ON e.org_id = i.org_id AND lower(trim(e.email)) = i.email AND e.status = 'active'
  LEFT JOIN auth.users u ON lower(u.email) = i.email
  WHERE i.token_hash = p_token_hash
    AND i.created_at > now() - interval '7 days'
  ORDER BY u.email_confirmed_at NULLS LAST
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.get_employee_invite(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_employee_invite(text) TO service_role;

COMMIT;

import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// Pulls course progress from the LearnHouse Admin API into training_assignments.
//
// Two ways in:
//   - Vercel Cron (GET, "Authorization: Bearer <CRON_SECRET>"): syncs every org.
//   - An org owner/admin from the dashboard (POST, Bearer Supabase access
//     token): syncs only that admin's org.
//
// Secrets (server-only, never VITE_-prefixed):
//   LEARNHOUSE_ADMIN_TOKEN     LearnHouse org API token (lh_...)
//   SUPABASE_SERVICE_ROLE_KEY  writes assignments across orgs (bypasses RLS)
//   CRON_SECRET                Vercel sends it with cron requests

const LH_API = (process.env.LEARNHOUSE_ADMIN_API ||
  'https://learn.adroadomain.com/api/v1/admin/default').replace(/\/$/, '')
const LH_TOKEN = process.env.LEARNHOUSE_ADMIN_TOKEN || ''
const CRON_SECRET = process.env.CRON_SECRET || ''
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || ''
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || ''
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || ''

const MAX_USER_PAGES = 50
const PAGE_SIZE = 100

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })
}

function bearer(request: Request): string {
  const h = request.headers.get('authorization') || ''
  return h.startsWith('Bearer ') ? h.slice(7) : ''
}

// Constant-time-ish comparison for the cron secret.
function sameSecret(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

// The admin API may answer with a bare array or a paged object.
function asList<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[]
  if (data && typeof data === 'object') {
    const o = data as Record<string, unknown>
    for (const key of ['items', 'users', 'data', 'results', 'courses', 'progress']) {
      if (Array.isArray(o[key])) return o[key] as T[]
    }
  }
  return []
}

async function lh(path: string): Promise<unknown> {
  const res = await fetch(`${LH_API}${path}`, {
    headers: { Authorization: `Bearer ${LH_TOKEN}`, Accept: 'application/json' },
  })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`LearnHouse ${path.split('?')[0]} answered ${res.status}`)
  return res.json()
}

interface LhUser { id: number | string; email?: string }
interface LhProgress {
  course_uuid: string
  status?: string
  completion_percentage?: number
}

async function learnhouseUsersByEmail(): Promise<Map<string, string>> {
  const map = new Map<string, string>()
  for (let page = 1; page <= MAX_USER_PAGES; page++) {
    const users = asList<LhUser>(await lh(`/users?page=${page}&limit=${PAGE_SIZE}`))
    for (const u of users) {
      if (u.email) map.set(u.email.trim().toLowerCase(), String(u.id))
    }
    if (users.length < PAGE_SIZE) break
  }
  return map
}

interface Employee { id: string; email: string; learnhouse_user_id: string | null }
interface Assignment {
  id: string
  employee_id: string
  status: string
  completed_at: string | null
  training_catalog: { learnhouse_course_id: string | null } | null
}

async function syncOrgs(db: SupabaseClient, orgId: string | null) {
  const lhUsers = await learnhouseUsersByEmail()

  let empQuery = db.from('employees').select('id, email, learnhouse_user_id').eq('status', 'active')
  if (orgId) empQuery = empQuery.eq('org_id', orgId)
  const { data: employees, error: empErr } = await empQuery
  if (empErr) throw new Error(`employees: ${empErr.message}`)

  let asgQuery = db
    .from('training_assignments')
    .select('id, employee_id, status, completed_at, training_catalog(learnhouse_course_id)')
    .neq('status', 'completed')
  if (orgId) asgQuery = asgQuery.eq('org_id', orgId)
  const { data: assignments, error: asgErr } = await asgQuery
  if (asgErr) throw new Error(`assignments: ${asgErr.message}`)

  const openByEmployee = new Map<string, Assignment[]>()
  for (const a of (assignments || []) as unknown as Assignment[]) {
    const list = openByEmployee.get(a.employee_id) || []
    list.push(a)
    openByEmployee.set(a.employee_id, list)
  }

  const stats = { employees: 0, linked: 0, started: 0, completed: 0, errors: [] as string[] }
  const now = new Date().toISOString()

  for (const emp of (employees || []) as Employee[]) {
    stats.employees++
    const lhId = lhUsers.get(emp.email.trim().toLowerCase())
    if (!lhId) continue // never opened LearnHouse yet: counts as not started

    if (emp.learnhouse_user_id !== lhId) {
      await db.from('employees').update({ learnhouse_user_id: lhId }).eq('id', emp.id)
      stats.linked++
    }

    const open = openByEmployee.get(emp.id)
    if (!open?.length) continue

    let progress: LhProgress[]
    try {
      progress = asList<LhProgress>(await lh(`/progress/${encodeURIComponent(lhId)}`))
    } catch (e) {
      stats.errors.push((e as Error).message)
      continue
    }
    const byCourse = new Map(progress.map(p => [p.course_uuid, p]))

    for (const a of open) {
      const courseId = a.training_catalog?.learnhouse_course_id
      const p = courseId ? byCourse.get(courseId) : undefined
      if (!p) continue

      const done = p.status === 'STATUS_COMPLETED' || (p.completion_percentage ?? 0) >= 100
      if (done) {
        await db
          .from('training_assignments')
          .update({ status: 'completed', completed_at: a.completed_at || now, updated_at: now })
          .eq('id', a.id)
        stats.completed++
      } else if (a.status === 'assigned') {
        // Keep 'overdue' as is: starting late is still late.
        await db
          .from('training_assignments')
          .update({ status: 'in_progress', updated_at: now })
          .eq('id', a.id)
        stats.started++
      }
    }
  }
  return stats
}

async function run(orgId: string | null): Promise<Response> {
  if (!LH_TOKEN) return json(503, { error: 'LearnHouse sync is not configured' })
  if (!SUPABASE_URL || !SERVICE_KEY) return json(503, { error: 'Database access is not configured' })
  const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } })
  try {
    const stats = await syncOrgs(db, orgId)
    return json(200, { ok: true, ...stats, errors: stats.errors.slice(0, 5) })
  } catch (e) {
    console.error('sync-progress failed:', (e as Error).message)
    return json(502, { error: 'Sync failed. Check the LearnHouse token and server.' })
  }
}

// Vercel Cron
export async function GET(request: Request): Promise<Response> {
  if (!CRON_SECRET) return json(503, { error: 'Cron is not configured' })
  if (!sameSecret(bearer(request), CRON_SECRET)) return json(401, { error: 'Unauthorized' })
  return run(null)
}

// "Sync now" from the dashboard: owners and admins, their own org only.
export async function POST(request: Request): Promise<Response> {
  const token = bearer(request)
  if (!token) return json(401, { error: 'Not signed in' })
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return json(500, { error: 'Auth is not configured' })

  const anon = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } })
  const { data: userData, error } = await anon.auth.getUser(token)
  if (error || !userData.user) return json(401, { error: 'Not signed in' })

  if (!SERVICE_KEY) return json(503, { error: 'Database access is not configured' })
  const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } })
  const { data: membership } = await db
    .from('organization_members')
    .select('org_id, role')
    .eq('user_id', userData.user.id)
    .eq('status', 'active')
    .in('role', ['owner', 'admin'])
    .limit(1)
    .maybeSingle()
  if (!membership) return json(403, { error: 'Only organization admins can sync progress' })

  return run(membership.org_id as string)
}

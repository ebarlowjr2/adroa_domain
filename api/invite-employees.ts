import { createClient } from '@supabase/supabase-js'

// Emails employees that their company added them, with a link to their training.
//
// Called from the dashboard by an org owner/admin (Bearer Supabase access
// token) with the ids of employees who already exist. Addresses and names come
// from the database, never from the request, and claim_employee_invites()
// checks the caller's role and the sending limits.
//
// The link only opens a page. It is used when the person saves a password there
// (api/accept-invite.ts), so a mail scanner opening it uses nothing up.
//
// Server-only settings (never VITE_-prefixed):
//   RESEND_API_KEY             sends the email (RESEND, its name in our Vercel project, works too)
//   SUPABASE_SERVICE_ROLE_KEY  reads employees and logs what was sent
//   INVITE_FROM_EMAIL          optional sender; its domain must be verified in Resend

const RESEND_API_KEY = process.env.RESEND_API_KEY || process.env.RESEND || ''
const FROM = process.env.INVITE_FROM_EMAIL || 'Adroa Domain <no-reply@adroadomain.com>'
const SITE_URL = (process.env.SITE_URL || 'https://www.adroadomain.com').replace(/\/$/, '')
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || ''
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || ''
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || ''

const MAX_EMPLOYEES = 1000
const BATCH_SIZE = 100 // Resend's limit per request
const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
// One bad address makes Resend refuse the whole batch, so drop those first.
const EMAIL_RE = /^[a-z0-9._%+'-]+@([a-z0-9-]+\.)+[a-z]{2,}$/i

interface Invite {
  invite_id: string
  email: string
  first_name: string
  org_name: string
  has_login: boolean
  token: string
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })
}

// Names are typed by customers. Keep them on one short line, and break up
// anything a mail app would turn into a link ("evil.com", "https://...").
function plainName(value: string, max: number): string {
  return value
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ')
    .trim()
    .slice(0, max)
    .replace(/([.:/@])(?=\S)/g, '$1\u200b')
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

export function buildEmail(p: Invite) {
  const org = plainName(p.org_name, 80) || 'Your company'
  const name = plainName(p.first_name, 40) || 'there'
  const link = p.has_login
    ? `${SITE_URL}/my-training/login?email=${encodeURIComponent(p.email)}`
    : `${SITE_URL}/my-training/welcome?token=${p.token}`
  const button = p.has_login ? 'Sign in to your training' : 'Set your password'
  const intro = `${org} has added you to its security training on Adroa Domain.`
  const how = p.has_login
    ? `Sign in with ${p.email} to see the courses assigned to you.`
    : `Your account is set up. Choose a password to see the courses assigned to you. The link works for 7 days and is only for you, so please don't forward it. After that, sign in with ${p.email}.`
  const ignore = `If you don't work with ${org}, you can ignore this email.`

  const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#1f2937;max-width:560px">
<h2 style="margin:0 0 16px">Your security training is ready</h2>
<p>Hi ${escapeHtml(name)},</p>
<p>${escapeHtml(intro)}</p>
<p>${escapeHtml(how)}</p>
<p style="margin:24px 0"><a href="${escapeHtml(link)}" style="background:#0f766e;color:#ffffff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold;display:inline-block">${button}</a></p>
<p style="font-size:14px;color:#6b7280">${escapeHtml(ignore)}</p>
</div>`
  const text = `Hi ${name},\n\n${intro}\n\n${how}\n\n${button}: ${link}\n\n${ignore}\n`

  return { from: FROM, to: [p.email], subject: `${org} added you to security training`, html, text }
}

async function sendBatch(batch: Invite[]): Promise<boolean> {
  try {
    const res = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `employee-invite/${batch[0].invite_id}`,
      },
      body: JSON.stringify(batch.map(buildEmail)),
      signal: AbortSignal.timeout(15_000),
    })
    if (!res.ok) console.error('invite-employees: Resend answered', res.status, (await res.text()).slice(0, 300))
    return res.ok
  } catch (e) {
    console.error('invite-employees: Resend request failed:', (e as Error).message)
    return false
  }
}

export async function POST(request: Request): Promise<Response> {
  const auth = request.headers.get('authorization') || ''
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : ''
  if (!token) return json(401, { error: 'Not signed in' })
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return json(500, { error: 'Auth is not configured' })
  if (!RESEND_API_KEY || !SERVICE_KEY) return json(503, { error: 'Welcome emails are not set up yet' })

  let ids: unknown
  try {
    ids = ((await request.json()) as { employeeIds?: unknown } | null)?.employeeIds
  } catch {
    return json(400, { error: 'Invalid request' })
  }
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > MAX_EMPLOYEES ||
      !ids.every(id => typeof id === 'string' && UUID_RE.test(id))) {
    return json(400, { error: 'Invalid request' })
  }

  const anon = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } })
  const { data: userData, error: userErr } = await anon.auth.getUser(token)
  if (userErr || !userData.user) return json(401, { error: 'Not signed in' })

  const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } })
  const { data, error } = await db.rpc('claim_employee_invites', {
    p_user: userData.user.id,
    p_employee_ids: ids,
  })
  if (error) {
    if (error.code === '42501') return json(403, { error: 'Only organization admins can send welcome emails' })
    console.error('invite-employees: claim failed:', error.message)
    return json(500, { error: 'The welcome email could not be sent' })
  }

  const claimed = (data || []) as Invite[]
  const valid = claimed.filter(p => EMAIL_RE.test(p.email))
  const failed = claimed.filter(p => !EMAIL_RE.test(p.email))
  let sent = 0
  for (let i = 0; i < valid.length; i += BATCH_SIZE) {
    const batch = valid.slice(i, i + BATCH_SIZE)
    if (await sendBatch(batch)) sent += batch.length
    else failed.push(...batch)
  }

  // Forget the ones that didn't go out, so they can be tried again right away.
  for (let i = 0; i < failed.length; i += BATCH_SIZE) {
    const { error: delErr } = await db.from('employee_invites').delete()
      .in('id', failed.slice(i, i + BATCH_SIZE).map(p => p.invite_id))
    if (delErr) console.error('invite-employees: cleanup failed:', delErr.message)
  }

  return json(200, { sent, failed: failed.length, skipped: ids.length - claimed.length })
}

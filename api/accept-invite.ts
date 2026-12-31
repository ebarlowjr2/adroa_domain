import { createHash } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

// The "set your password" link in an employee's welcome email.
//
//   POST { token }            who the link is for, so the page can greet them
//   POST { token, password }  creates their login and signs them in
//
// The token was only ever sent to the employee's address, so holding it proves
// they own that address: no signup form and no second confirmation email.
// It can't change the password of a login that is already confirmed.

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || ''
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || ''

interface Invite {
  email: string
  first_name: string
  last_name: string
  org_name: string
  user_id: string | null
  has_login: boolean
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })
}

const FAILED = 'Something went wrong. Please try again.'

export async function POST(request: Request): Promise<Response> {
  if (!SUPABASE_URL || !SERVICE_KEY) return json(503, { error: FAILED })

  let body: { token?: unknown; password?: unknown } | null
  try {
    body = await request.json()
  } catch {
    return json(400, { error: 'Invalid request' })
  }
  const token = body?.token
  const password = body?.password
  if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) return json(200, { status: 'expired' })

  const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await db.rpc('get_employee_invite', {
    p_token_hash: createHash('sha256').update(token).digest('hex'),
  })
  if (error) {
    console.error('accept-invite: lookup failed:', error.message)
    return json(500, { error: FAILED })
  }
  const invite = (data as Invite[] | null)?.[0]
  if (!invite) return json(200, { status: 'expired' })
  if (invite.has_login) return json(200, { status: 'has_login', email: invite.email })

  if (password === undefined) {
    return json(200, {
      status: 'ready', email: invite.email, firstName: invite.first_name, orgName: invite.org_name,
    })
  }
  if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
    return json(400, { error: 'Password must be between 8 and 72 characters.' })
  }

  const account = {
    password,
    email_confirm: true,
    user_metadata: { first_name: invite.first_name, last_name: invite.last_name, app: 'employee' },
  }
  // An unconfirmed login is one somebody started on the signup page. Its
  // password may not be this person's, so it is replaced.
  const { error: saveErr } = invite.user_id
    ? await db.auth.admin.updateUserById(invite.user_id, account)
    : await db.auth.admin.createUser({ email: invite.email, ...account })
  if (saveErr) {
    if (saveErr.code === 'weak_password') return json(400, { error: saveErr.message })
    console.error('accept-invite: saving the login failed:', saveErr.message)
    return json(500, { error: FAILED })
  }

  // A one-time sign-in for the page, since the normal sign-in needs a CAPTCHA.
  const { data: link, error: linkErr } = await db.auth.admin.generateLink({ type: 'magiclink', email: invite.email })
  if (linkErr) console.error('accept-invite: sign-in link failed:', linkErr.message)
  return json(200, { status: 'done', email: invite.email, signIn: link?.properties?.hashed_token ?? null })
}

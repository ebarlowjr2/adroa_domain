import { SignJWT } from 'jose'
import { createClient } from '@supabase/supabase-js'

// Server-side SSO token minting for LearnHouse.
//
// The signing secret must never reach the browser. It lives in the
// SSO_SECRET env var (no VITE_ prefix, so Vite never bundles it), and the
// token is only issued for the user proven by a valid Supabase access token.
// The identity in the token comes from Supabase, never from the request body.

const SSO_SECRET = process.env.SSO_SECRET || ''
const SSO_ENDPOINT = process.env.SSO_ENDPOINT || 'https://learn.adroadomain.com/sso/login'
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || ''
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || ''

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })
}

// Only allow redirects to a path on the LearnHouse site (no open redirect).
function safePath(p: unknown): string | null {
  if (typeof p !== 'string') return null
  if (!p.startsWith('/') || p.startsWith('//') || p.includes('\\')) return null
  if (p.length > 512) return null
  return p
}

export async function POST(request: Request): Promise<Response> {
  if (!SSO_SECRET) return json(503, { error: 'SSO is not configured' })
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return json(500, { error: 'Auth is not configured' })

  const auth = request.headers.get('authorization') || ''
  const accessToken = auth.startsWith('Bearer ') ? auth.slice(7) : ''
  if (!accessToken) return json(401, { error: 'Not signed in' })

  let body: { redirect?: unknown }
  try {
    body = await request.json()
  } catch {
    return json(400, { error: 'Invalid request' })
  }
  const redirect = safePath(body.redirect)
  if (!redirect) return json(400, { error: 'Invalid redirect path' })

  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data, error } = await supabase.auth.getUser(accessToken)
  const user = data?.user
  if (error || !user?.email) return json(401, { error: 'Not signed in' })

  const meta = (user.user_metadata || {}) as Record<string, unknown>
  const token = await new SignJWT({
    sub: user.email,
    email: user.email,
    first_name: typeof meta.first_name === 'string' ? meta.first_name : '',
    last_name: typeof meta.last_name === 'string' ? meta.last_name : '',
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('60s')
    .sign(new TextEncoder().encode(SSO_SECRET))

  const params = new URLSearchParams({ token, redirect })
  return json(200, { url: `${SSO_ENDPOINT}?${params.toString()}` })
}

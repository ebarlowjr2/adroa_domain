import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { AuthShell } from '@/pages/auth/AuthShell'

// Landing page of the welcome email. The company already entered the
// employee's details, so all that is left is choosing a password.

type Reply =
  | { status: 'ready'; email: string; firstName: string; orgName: string }
  | { status: 'has_login'; email: string }
  | { status: 'expired' }
  | { status: 'done'; email: string; signIn: string | null }
  | { status: 'error'; message: string }

async function callApi(body: { token: string; password?: string }): Promise<Reply> {
  const message = 'Something went wrong. Please try again.'
  try {
    const res = await fetch('/api/accept-invite', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = await res.json()
    return res.ok ? data : { status: 'error', message: data.error || message }
  } catch {
    return { status: 'error', message }
  }
}

export default function EmployeeWelcome() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const navigate = useNavigate()
  const [invite, setInvite] = useState<Reply | null>(null)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const load = useCallback(async () => {
    setInvite(null)
    setInvite(await callApi({ token }))
  }, [token])

  useEffect(() => { load() }, [load])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }
    if (password !== confirm) {
      setError('The two passwords do not match.')
      return
    }
    setLoading(true)
    const reply = await callApi({ token, password })
    if (reply.status === 'done') {
      const signedIn = reply.signIn
        ? !(await supabase.auth.verifyOtp({ token_hash: reply.signIn, type: 'magiclink' })).error
        : false
      navigate(signedIn ? '/my-training' : `/my-training/login?email=${encodeURIComponent(reply.email)}`, { replace: true })
      return
    }
    setLoading(false)
    if (reply.status === 'error') setError(reply.message)
    else setInvite(reply)
  }

  if (!invite) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-brand-bg">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand-accent border-t-transparent" />
      </div>
    )
  }

  if (invite.status === 'error') {
    return (
      <AuthShell title="We couldn't open your link" subtitle={invite.message}>
        <Button type="button" className="w-full" onClick={load}>Try again</Button>
      </AuthShell>
    )
  }

  if (invite.status === 'has_login') {
    return (
      <AuthShell title="Your password is already set" subtitle={`Sign in with ${invite.email} to see your training.`}>
        <p className="text-center text-sm">
          <Link to={`/my-training/login?email=${encodeURIComponent(invite.email)}`} className="text-brand-accent hover:underline">
            Go to sign in
          </Link>
        </p>
      </AuthShell>
    )
  }

  if (invite.status !== 'ready') {
    return (
      <AuthShell
        title="This link has expired"
        subtitle="Links work for 7 days. Ask your company's administrator to send you a new welcome email."
      >
        <p className="text-center text-sm text-white/50">
          Already set your password? <Link to="/my-training/login" className="text-brand-accent hover:underline">Sign in</Link>
        </p>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      title={`Welcome, ${invite.firstName}`}
      subtitle={`${invite.orgName} has set up your training account. Choose a password to get started.`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input id="email" name="email" type="email" label="Your sign-in email" autoComplete="username" value={invite.email} readOnly />
        <Input id="password" name="password" type="password" label="Password" autoComplete="new-password"
          placeholder="At least 8 characters" value={password} onChange={e => setPassword(e.target.value)}
          required minLength={8} maxLength={72} />
        <Input id="confirm" name="confirm" type="password" label="Repeat password" autoComplete="new-password"
          value={confirm} onChange={e => setConfirm(e.target.value)} required minLength={8} maxLength={72} />
        {error && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">{error}</div>
        )}
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? 'Saving...' : 'Save password and start'}
        </Button>
      </form>
    </AuthShell>
  )
}

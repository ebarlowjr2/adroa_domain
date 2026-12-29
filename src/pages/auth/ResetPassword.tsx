import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { AuthShell, audienceRoutes, type Audience } from './AuthShell'

// Landing page of the reset email. Opening the link signs the user in (the
// Supabase client reads the token from the URL), and that session is what
// allows setting a new password. No session means the link is used or expired.
export default function ResetPassword({ audience }: { audience: Audience }) {
  const routes = audienceRoutes[audience]
  const { user, loading: authLoading } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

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
    const { error: err } = await supabase.auth.updateUser({ password })
    setLoading(false)
    if (err) {
      setError(err.message)
      return
    }
    navigate(routes.home, { replace: true })
  }

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-brand-bg">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand-accent border-t-transparent" />
      </div>
    )
  }

  if (!user) {
    return (
      <AuthShell title="This link has expired" subtitle="Reset links work once and only for a short time.">
        <p className="text-center text-sm">
          <Link to={routes.forgot} className="text-brand-accent hover:underline">Send a new link</Link>
        </p>
      </AuthShell>
    )
  }

  return (
    <AuthShell title="Choose a new password" subtitle={user.email}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input id="password" name="password" type="password" label="New password" autoComplete="new-password"
          placeholder="At least 8 characters" value={password} onChange={e => setPassword(e.target.value)} required minLength={8} />
        <Input id="confirm" name="confirm" type="password" label="Repeat new password" autoComplete="new-password"
          value={confirm} onChange={e => setConfirm(e.target.value)} required minLength={8} />
        {error && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">{error}</div>
        )}
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? 'Saving...' : 'Save password'}
        </Button>
      </form>
    </AuthShell>
  )
}

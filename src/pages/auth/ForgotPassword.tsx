import { useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Turnstile, captchaEnabled } from '@/components/Turnstile'
import { AuthShell, audienceRoutes, type Audience } from './AuthShell'

export default function ForgotPassword({ audience }: { audience: Audience }) {
  const routes = audienceRoutes[audience]
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [captchaKey, setCaptchaKey] = useState(0)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (captchaEnabled && !captchaToken) {
      setError('Please complete the security check.')
      return
    }
    setLoading(true)
    const { error: err } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}${routes.reset}`,
      captchaToken: captchaToken ?? undefined,
    })
    setLoading(false)
    if (err) {
      setError(err.message)
      setCaptchaKey(k => k + 1)
      return
    }
    setSent(true)
  }

  // Same answer whether or not the address has an account, so this page can't
  // be used to find out who is registered.
  if (sent) {
    return (
      <AuthShell
        title="Check your email"
        subtitle={<>If <span className="font-medium text-white">{email}</span> has an account, we sent it a link to set a new password.</>}
      >
        <p className="text-center text-sm text-white/50">
          Nothing after a few minutes? Check your spam folder.{' '}
          <Link to={routes.login} className="text-brand-accent hover:underline">Back to sign in</Link>
        </p>
      </AuthShell>
    )
  }

  return (
    <AuthShell title="Reset your password" subtitle="Enter your email and we'll send you a link">
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input id="email" name="email" type="email" label="Email" autoComplete="email" value={email}
          onChange={e => setEmail(e.target.value)} required />
        <Turnstile key={captchaKey} onToken={setCaptchaToken} />
        {error && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">{error}</div>
        )}
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? 'Sending...' : 'Send reset link'}
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-white/50">
        <Link to={routes.login} className="text-brand-accent hover:underline">Back to sign in</Link>
      </p>
    </AuthShell>
  )
}

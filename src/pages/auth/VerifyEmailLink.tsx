import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { isAuthRetryableFetchError, type EmailOtpType } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { AuthShell } from './AuthShell'

// Landing page for the links in Supabase's emails (see
// docs/auth-email-templates.md). Mail scanners such as Microsoft 365 Safe Links
// open every link before the user does. The token works once, so it must only be
// used when a person presses the button, never when the page loads.

const linkTypes: EmailOtpType[] = ['recovery', 'signup', 'invite', 'magiclink', 'email', 'email_change']

function nextPath(next: string | null, isRecovery: boolean) {
  const fallback = isRecovery ? '/org/reset-password' : '/org/confirm'
  if (!next) return fallback
  try {
    // Anyone can edit the link, so never leave this site.
    const url = new URL(next, window.location.origin)
    if (url.origin !== window.location.origin || url.pathname === '/') return fallback
    // One leading slash only: "//host" would be read as another site.
    return url.pathname.replace(/^\/+/, '/') + url.search
  } catch {
    return fallback
  }
}

function retryLink(next: string, isRecovery: boolean) {
  const area = next.startsWith('/my-training') ? '/my-training' : next.startsWith('/vcm') ? '/vcm' : '/org'
  if (isRecovery) return { to: `${area === '/vcm' ? '/org' : area}/forgot-password`, label: 'Send a new link' }
  return { to: `${area}/login`, label: 'Go to sign in' }
}

export default function VerifyEmailLink() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)
  const [expired, setExpired] = useState(false)
  const [error, setError] = useState('')

  const tokenHash = params.get('token_hash')
  const type = linkTypes.find(t => t === params.get('type'))
  const isRecovery = type === 'recovery'
  const next = nextPath(params.get('next'), isRecovery)

  const handleContinue = async () => {
    if (!tokenHash || !type) return
    setError('')
    setLoading(true)
    const { error: err } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type })
    if (!err) {
      navigate(next, { replace: true })
      return
    }
    setLoading(false)
    // The token is still good after a network or server failure or a rate limit.
    if (isAuthRetryableFetchError(err) || err.status === 429) {
      setError('Something went wrong. Please wait a moment and try again.')
    } else {
      setExpired(true)
    }
  }

  if (expired || !tokenHash || !type) {
    const retry = retryLink(next, isRecovery)
    return (
      <AuthShell
        title="This link has expired"
        subtitle={isRecovery || !type
          ? 'Links work once and only for a short time.'
          : 'If you already confirmed your email, you can sign in. If not, sign up again to get a new link.'}
      >
        <p className="text-center text-sm">
          <Link to={retry.to} className="text-brand-accent hover:underline">{retry.label}</Link>
        </p>
      </AuthShell>
    )
  }

  return (
    <AuthShell
      title={isRecovery ? 'Reset your password' : 'Confirm your email'}
      subtitle={isRecovery ? 'Continue to choose a new password.' : 'One more step to finish.'}
    >
      {error && (
        <div className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">{error}</div>
      )}
      <Button type="button" className="w-full" disabled={loading} onClick={handleContinue}>
        {loading ? 'Please wait...' : isRecovery ? 'Continue' : 'Confirm email'}
      </Button>
    </AuthShell>
  )
}

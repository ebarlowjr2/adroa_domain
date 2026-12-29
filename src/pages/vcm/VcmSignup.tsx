import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useVcmAuth } from '@/contexts/VcmAuthContext'
import { Award } from 'lucide-react'
import { Turnstile, captchaEnabled } from '@/components/Turnstile'

export default function VcmSignup() {
  const { signUp } = useVcmAuth()
  const navigate = useNavigate()
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [confirmation, setConfirmation] = useState(false)
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [captchaKey, setCaptchaKey] = useState(0)
  const [honeypot, setHoneypot] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    // Honeypot: real users never see or fill this field.
    if (honeypot) {
      setConfirmation(true)
      return
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.')
      return
    }
    if (captchaEnabled && !captchaToken) {
      setError('Please complete the security check.')
      return
    }
    setLoading(true)
    const result = await signUp(email, password, firstName, lastName, captchaToken ?? undefined)
    setLoading(false)
    if (result.error) {
      setError(result.error)
      setCaptchaKey(k => k + 1)
    } else if (result.needsConfirmation) {
      setError('')
      setConfirmation(true)
    } else {
      navigate('/vcm/dashboard')
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-brand-bg px-4">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <Link to="/vcm" className="inline-flex items-center gap-2 text-brand-accent">
            <Award size={28} />
            <span className="text-xl font-bold">Virtual Certification Manager</span>
          </Link>
          <p className="mt-2 text-sm text-white/40">
            Create your free account to start tracking certifications
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-brand-card p-8">
          {confirmation ? (
            <div className="text-center">
              <h2 className="mb-3 text-xl font-semibold text-white">Check Your Email</h2>
              <p className="text-sm text-white/60">
                We sent a confirmation link to <span className="text-brand-accent">{email}</span>.
                Click the link to activate your account, then sign in.
              </p>
              <Link
                to="/vcm/login"
                className="mt-6 inline-flex rounded-xl bg-brand-accent px-6 py-2.5 text-sm font-medium text-white hover:bg-brand-accent-light"
              >
                Go to Sign In
              </Link>
            </div>
          ) : (
          <>
          <h2 className="mb-6 text-xl font-semibold text-white">Create Account</h2>

          {error && (
            <div className="mb-4 rounded-lg bg-red-500/10 px-4 py-3 text-sm text-red-400">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1.5 block text-sm text-white/60">First Name</label>
                <input
                  type="text"
                  value={firstName}
                  onChange={e => setFirstName(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white placeholder-white/30 focus:border-brand-accent focus:outline-none"
                  placeholder="John"
                  required
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm text-white/60">Last Name</label>
                <input
                  type="text"
                  value={lastName}
                  onChange={e => setLastName(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white placeholder-white/30 focus:border-brand-accent focus:outline-none"
                  placeholder="Doe"
                  required
                />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-sm text-white/60">Email</label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white placeholder-white/30 focus:border-brand-accent focus:outline-none"
                placeholder="you@example.com"
                required
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm text-white/60">Password</label>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white placeholder-white/30 focus:border-brand-accent focus:outline-none"
                placeholder="At least 6 characters"
                required
              />
            </div>
            <input
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              className="hidden"
              value={honeypot}
              onChange={e => setHoneypot(e.target.value)}
            />
            <Turnstile key={captchaKey} onToken={setCaptchaToken} />
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-brand-accent px-4 py-2.5 text-sm font-medium text-white hover:bg-brand-accent-light disabled:opacity-50"
            >
              {loading ? 'Creating account...' : 'Create Free Account'}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-white/40">
            Already have an account?{' '}
            <Link to="/vcm/login" className="text-brand-accent hover:underline">
              Sign in
            </Link>
          </p>
          </>
          )}
        </div>

        <p className="mt-6 text-center text-xs text-white/30">
          <Link to="/" className="hover:text-white/60">Adroa Domain</Link>
          {' · '}
          <Link to="/vcm" className="hover:text-white/60">Back to VCM</Link>
        </p>
      </div>
    </div>
  )
}

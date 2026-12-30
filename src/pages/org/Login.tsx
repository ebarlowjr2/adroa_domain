import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Turnstile, captchaEnabled } from '@/components/Turnstile'

export default function Login() {
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({ email: '', password: '' })
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [captchaKey, setCaptchaKey] = useState(0)

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm(prev => ({ ...prev, [e.target.name]: e.target.value }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (captchaEnabled && !captchaToken) {
      setError('Please complete the security check.')
      return
    }
    setLoading(true)

    try {
      const timeoutPromise = new Promise<{ error: string }>((resolve) =>
        setTimeout(() => resolve({ error: 'Sign in timed out. Please check your connection and try again.' }), 15000)
      )
      const result = await Promise.race([
        signIn(form.email, form.password, captchaToken ?? undefined),
        timeoutPromise,
      ])

      if (result.error) {
        setError(result.error)
        setLoading(false)
        setCaptchaKey(k => k + 1)
        return
      }

      navigate(location.state?.from === '/admin' ? '/admin' : '/dashboard')
    } catch {
      setError('An unexpected error occurred. Please try again.')
      setLoading(false)
    }
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-brand-bg">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_60%_at_70%_10%,rgba(0,175,241,0.15),transparent_60%)]" />
      <div className="container mx-auto flex min-h-screen items-center justify-center px-6 py-12">
        <div className="w-full max-w-md">
          <div className="mb-8 text-center">
            <Link to="/" className="text-2xl font-bold text-brand-accent">
              Adroa Domain
            </Link>
            <h1 className="mt-4 text-3xl font-bold text-white">Sign in to your dashboard</h1>
            <p className="mt-2 text-white/60">Manage your organization's cybersecurity training</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              id="email"
              name="email"
              type="email"
              label="Email"
              placeholder="jane@acme.com"
              value={form.email}
              onChange={handleChange}
              required
            />

            <Input
              id="password"
              name="password"
              type="password"
              label="Password"
              placeholder="Your password"
              value={form.password}
              onChange={handleChange}
              required
            />

            <div className="text-right text-sm">
              <Link to="/org/forgot-password" className="text-brand-accent hover:underline">
                Forgot password?
              </Link>
            </div>

            <Turnstile key={captchaKey} onToken={setCaptchaToken} />

            {error && (
              <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
                {error}
              </div>
            )}

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Signing in...' : 'Sign In'}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-white/50">
            Don&apos;t have an account?{' '}
            <Link to="/org/signup" className="text-brand-accent hover:underline">
              Create organization
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}

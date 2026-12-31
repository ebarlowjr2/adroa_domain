import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Turnstile, captchaEnabled } from '@/components/Turnstile'

export default function EmployeeLogin() {
  const { signIn } = useAuth()
  const navigate = useNavigate()
  // Filled in from the link in the welcome email.
  const [params] = useSearchParams()
  const [form, setForm] = useState({ email: params.get('email') ?? '', password: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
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
    const result = await signIn(form.email, form.password, captchaToken ?? undefined)
    setLoading(false)
    if (result.error) {
      setError(result.error)
      setCaptchaKey(k => k + 1)
      return
    }
    navigate('/my-training')
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-brand-bg px-6">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <Link to="/" className="text-2xl font-bold text-brand-accent">Adroa Domain</Link>
          <h1 className="mt-4 text-3xl font-bold text-white">Employee sign in</h1>
          <p className="mt-2 text-white/60">See and start the training your company assigned you</p>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input id="email" name="email" type="email" label="Work email" value={form.email}
            onChange={e => setForm(f => ({ ...f, email: e.target.value }))} required />
          <Input id="password" name="password" type="password" label="Password" value={form.password}
            onChange={e => setForm(f => ({ ...f, password: e.target.value }))} required />
          <div className="text-right text-sm">
            <Link to="/my-training/forgot-password" className="text-brand-accent hover:underline">Forgot password?</Link>
          </div>
          <Turnstile key={captchaKey} onToken={setCaptchaToken} />
          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">{error}</div>
          )}
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? 'Signing in...' : 'Sign In'}
          </Button>
        </form>
        <p className="mt-6 text-center text-sm text-white/50">
          First time here? Use the link in your welcome email. No email?{' '}
          <Link to="/my-training/signup" className="text-brand-accent hover:underline">Create your login</Link>
        </p>
        <p className="mt-2 text-center text-xs text-white/40">
          Company administrator? <Link to="/org/login" className="hover:text-white/70">Sign in to the dashboard</Link>
        </p>
      </div>
    </div>
  )
}

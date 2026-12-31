import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { isExistingAccount, EXISTING_ACCOUNT_MESSAGE } from '@/lib/existing-account'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Turnstile, captchaEnabled } from '@/components/Turnstile'

export default function EmployeeSignup() {
  // Filled in from the link in the welcome email.
  const [params] = useSearchParams()
  const [form, setForm] = useState({ firstName: '', lastName: '', email: params.get('email') ?? '', password: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [captchaKey, setCaptchaKey] = useState(0)
  const [sent, setSent] = useState(false)
  const [honeypot, setHoneypot] = useState('')

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm(f => ({ ...f, [k]: e.target.value }))

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (honeypot) {
      setSent(true)
      return
    }
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }
    if (captchaEnabled && !captchaToken) {
      setError('Please complete the security check.')
      return
    }
    setLoading(true)
    const { data, error: err } = await supabase.auth.signUp({
      email: form.email,
      password: form.password,
      options: {
        data: { first_name: form.firstName, last_name: form.lastName, app: 'employee' },
        emailRedirectTo: `${window.location.origin}/my-training`,
        captchaToken: captchaToken ?? undefined,
      },
    })
    setLoading(false)
    if (err) {
      setError(err.message)
      setCaptchaKey(k => k + 1)
      return
    }
    if (isExistingAccount(data.user)) {
      setError(EXISTING_ACCOUNT_MESSAGE)
      setCaptchaKey(k => k + 1)
      return
    }
    setSent(true)
  }

  if (sent) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-brand-bg px-6">
        <div className="w-full max-w-md text-center">
          <Link to="/" className="text-2xl font-bold text-brand-accent">Adroa Domain</Link>
          <h1 className="mt-4 text-3xl font-bold text-white">Check your email</h1>
          <p className="mt-2 text-white/60">
            We sent a confirmation link to <span className="font-medium text-white">{form.email}</span>.
            Click it, and your assigned training will be waiting.
          </p>
          <p className="mt-6 text-sm text-white/50">
            Already confirmed? <Link to="/my-training/login" className="text-brand-accent hover:underline">Sign in</Link>
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-brand-bg px-6 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <Link to="/" className="text-2xl font-bold text-brand-accent">Adroa Domain</Link>
          <h1 className="mt-4 text-3xl font-bold text-white">Create your employee login</h1>
          <p className="mt-2 text-white/60">Use the work email your company has on file for you</p>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Input id="firstName" name="firstName" label="First name" value={form.firstName} onChange={set('firstName')} required />
            <Input id="lastName" name="lastName" label="Last name" value={form.lastName} onChange={set('lastName')} required />
          </div>
          <Input id="email" name="email" type="email" label="Work email" value={form.email} onChange={set('email')} required />
          <Input id="password" name="password" type="password" label="Password" placeholder="At least 8 characters"
            value={form.password} onChange={set('password')} required minLength={8} />
          <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden"
            value={honeypot} onChange={e => setHoneypot(e.target.value)} />
          <Turnstile key={captchaKey} onToken={setCaptchaToken} />
          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">{error}</div>
          )}
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? 'Creating login...' : 'Create login'}
          </Button>
        </form>
        <p className="mt-6 text-center text-sm text-white/50">
          Already have a login? <Link to="/my-training/login" className="text-brand-accent hover:underline">Sign in</Link>
        </p>
      </div>
    </div>
  )
}

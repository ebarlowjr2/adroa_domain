import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

// Which login a password page belongs to. Both use the same Supabase accounts;
// only the links and the landing page differ.
export type Audience = 'org' | 'employee'

export const audienceRoutes: Record<Audience, { login: string; forgot: string; reset: string; home: string }> = {
  org: {
    login: '/org/login',
    forgot: '/org/forgot-password',
    reset: '/org/reset-password',
    home: '/dashboard',
  },
  employee: {
    login: '/my-training/login',
    forgot: '/my-training/forgot-password',
    reset: '/my-training/reset-password',
    home: '/my-training',
  },
}

export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-brand-bg px-6 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <Link to="/" className="text-2xl font-bold text-brand-accent">Adroa Domain</Link>
          <h1 className="mt-4 text-3xl font-bold text-white">{title}</h1>
          {subtitle && <p className="mt-2 text-white/60">{subtitle}</p>}
        </div>
        {children}
      </div>
    </div>
  )
}

import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import type { ReactNode } from 'react'

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, organization, loading, signOut } = useAuth()

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-brand-bg">
        <div className="text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-brand-accent border-t-transparent" />
          <p className="mt-3 text-sm text-white/60">Loading...</p>
        </div>
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/org/login" replace />
  }

  // Signed in but not on any organization's admin team: this is an employee
  // (or a business signup whose organization is still being created).
  if (!organization) {
    return <Navigate to="/my-training" replace />
  }

  // Deactivated by the global admin. The database blocks the data as well.
  if (organization.status !== 'active') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-brand-bg px-6">
        <div className="max-w-md rounded-2xl border border-white/10 bg-brand-card p-8 text-center">
          <h1 className="text-xl font-bold text-white">{organization.name} is not active</h1>
          <p className="mt-2 text-sm text-white/60">
            Your training records are safe. <Link to="/contact" className="text-brand-accent hover:underline">Contact us</Link> to
            turn access back on.
          </p>
          <button onClick={signOut} className="mt-6 text-sm text-white/60 hover:text-white">Sign out</button>
        </div>
      </div>
    )
  }

  return <>{children}</>
}

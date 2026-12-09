import { Navigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import type { ReactNode } from 'react'

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, organization, loading } = useAuth()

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

  return <>{children}</>
}

import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'

// This check only decides what to show. The data itself is protected in the
// database: every admin_* function refuses anyone not in platform_admins.
export function AdminLayout({ children }: { children: ReactNode }) {
  const { user, loading, organization, signOut } = useAuth()
  const navigate = useNavigate()
  const userId = user?.id
  const [access, setAccess] = useState<{ userId: string; result: 'yes' | 'no' | 'error' } | null>(null)

  useEffect(() => {
    if (!userId) return
    let current = true
    supabase.rpc('is_platform_admin').then(({ data, error }) => {
      if (current) setAccess({ userId, result: error ? 'error' : data === true ? 'yes' : 'no' })
    })
    return () => { current = false }
  }, [userId])

  if (!loading && !user) return <Navigate to="/org/login" state={{ from: '/admin' }} replace />

  if (loading || access?.userId !== userId) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-brand-bg">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand-accent border-t-transparent" />
      </div>
    )
  }

  const handleSignOut = async () => {
    await signOut()
    navigate('/org/login')
  }

  return (
    <div className="min-h-screen bg-brand-bg">
      <header className="border-b border-white/10 bg-brand-card">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <Link to="/admin" className="text-lg font-bold text-brand-accent">
            Adroa Domain <span className="text-sm font-normal text-white/50">Global admin</span>
          </Link>
          <div className="flex items-center gap-4 text-sm text-white/60">
            {organization && <Link to="/dashboard" className="hover:text-white">My company</Link>}
            <span className="hidden sm:inline">{user?.email}</span>
            <button onClick={handleSignOut} className="inline-flex items-center gap-1 hover:text-white">
              <LogOut size={14} /> Sign out
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {access?.result === 'yes' ? children : (
          <div className="mx-auto mt-16 max-w-md rounded-2xl border border-white/10 bg-brand-card p-8 text-center">
            <p className="text-white">
              {access?.result === 'no'
                ? 'This login does not have access to this page.'
                : 'Could not check your access. Please try again in a moment.'}
            </p>
          </div>
        )}
      </main>
    </div>
  )
}

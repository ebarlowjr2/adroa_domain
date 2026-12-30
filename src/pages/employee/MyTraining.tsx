import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { BookOpen, CheckCircle, Clock, AlertTriangle, ExternalLink, LogOut } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { dueDateEnd, formatDueDate } from '@/lib/due-date'
import { supabase } from '@/lib/supabase'
import { openWithSso } from '@/services/sso'
import { Badge } from '@/components/ui/badge'
import type { TrainingAssignment, TrainingCatalog } from '@/lib/types'

type Row = TrainingAssignment & { training: TrainingCatalog | null }

function effectiveStatus(a: TrainingAssignment): TrainingAssignment['status'] {
  if (a.status === 'completed') return 'completed'
  if (a.status === 'overdue') return 'overdue'
  const due = dueDateEnd(a.due_date)
  return due < new Date() ? 'overdue' : a.status
}

const statusLabel: Record<TrainingAssignment['status'], string> = {
  assigned: 'Not started',
  in_progress: 'In progress',
  completed: 'Completed',
  overdue: 'Overdue',
}

export default function MyTraining() {
  const { user, loading: authLoading, organization, signOut } = useAuth()
  const navigate = useNavigate()
  const [rows, setRows] = useState<Row[]>([])
  const [orgNames, setOrgNames] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    // Link this login to the employee record(s) an admin created for this email.
    await supabase.rpc('link_employee_account')

    const { data: emps, error: empErr } = await supabase
      .from('employees')
      .select('id, org_id')
      .eq('user_id', user!.id)
    if (empErr) {
      setError('Could not load your training. Please try again.')
      setLoading(false)
      return
    }

    const empIds = (emps || []).map(e => e.id)
    const orgIds = [...new Set((emps || []).map(e => e.org_id))]

    if (empIds.length === 0) {
      setRows([])
      setLoading(false)
      return
    }

    const [{ data: assignments }, { data: orgs }] = await Promise.all([
      supabase
        .from('training_assignments')
        .select('*, training:training_catalog(*)')
        .in('employee_id', empIds)
        .order('due_date'),
      supabase.from('organizations').select('name').in('id', orgIds),
    ])

    setRows((assignments as Row[]) || [])
    setOrgNames((orgs || []).map(o => o.name))
    setLoading(false)
  }, [user])

  useEffect(() => {
    if (user) load()
  }, [user, load])

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-brand-bg">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand-accent border-t-transparent" />
      </div>
    )
  }
  if (!user) return <Navigate to="/my-training/login" replace />

  const open = rows.filter(r => effectiveStatus(r) !== 'completed')
  const done = rows.filter(r => effectiveStatus(r) === 'completed')

  const startCourse = (r: Row) => {
    const id = r.training?.learnhouse_course_id
    if (!id) return
    openWithSso(`/course/${id.replace('course_', '')}`)
  }

  const handleSignOut = async () => {
    await signOut()
    navigate('/my-training/login')
  }

  return (
    <div className="min-h-screen bg-brand-bg">
      <header className="border-b border-white/10">
        <div className="container mx-auto flex items-center justify-between px-6 py-4">
          <Link to="/" className="text-lg font-bold text-brand-accent">Adroa Domain</Link>
          <div className="flex items-center gap-4 text-sm text-white/60">
            {organization && (
              <Link to="/dashboard" className="hover:text-white">Admin dashboard</Link>
            )}
            <span className="hidden sm:inline">{user.email}</span>
            <button onClick={handleSignOut} className="inline-flex items-center gap-1 hover:text-white">
              <LogOut size={14} /> Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="container mx-auto max-w-3xl px-6 py-10">
        <h1 className="text-3xl font-bold text-white">My Training</h1>
        {orgNames.length > 0 && (
          <p className="mt-1 text-white/60">Assigned by {orgNames.join(', ')}</p>
        )}

        {error && (
          <div className="mt-6 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">{error}</div>
        )}

        {loading ? (
          <p className="mt-10 text-white/60">Loading your training...</p>
        ) : rows.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-white/10 bg-brand-card p-8 text-center">
            <BookOpen className="mx-auto mb-3 text-brand-accent" size={32} />
            <p className="text-white">No training assigned to {user.email} yet.</p>
            <p className="mt-2 text-sm text-white/60">
              If your company has assigned you training, make sure you signed up with the same email
              address your administrator used, and that you confirmed it.
            </p>
          </div>
        ) : (
          <>
            <section className="mt-8">
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-white/50">To do ({open.length})</h2>
              {open.length === 0 && <p className="text-white/60">You're all caught up.</p>}
              <ul className="space-y-3">
                {open.map(r => {
                  const s = effectiveStatus(r)
                  return (
                    <li key={r.id} className="flex flex-col gap-3 rounded-xl border border-white/10 bg-brand-card p-5 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <div className="font-semibold text-white">{r.training?.title ?? 'Course'}</div>
                        <div className="mt-1 flex items-center gap-3 text-xs text-white/50">
                          <span className="inline-flex items-center gap-1">
                            {s === 'overdue' ? <AlertTriangle size={12} /> : <Clock size={12} />}
                            Due {formatDueDate(r.due_date)}
                          </span>
                          {r.training?.estimated_minutes ? <span>{r.training.estimated_minutes} min</span> : null}
                          <Badge variant={s === 'overdue' ? 'danger' : s === 'in_progress' ? 'warning' : 'default'}>
                            {statusLabel[s]}
                          </Badge>
                        </div>
                      </div>
                      {r.training?.learnhouse_course_id ? (
                        <button
                          onClick={() => startCourse(r)}
                          className="inline-flex items-center justify-center gap-1 rounded-xl bg-brand-accent px-4 py-2 text-sm font-medium text-white hover:bg-brand-accent-light"
                        >
                          {s === 'in_progress' ? 'Continue' : 'Start'} <ExternalLink size={14} />
                        </button>
                      ) : (
                        <span className="text-xs text-white/40">Course link coming soon</span>
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>

            {done.length > 0 && (
              <section className="mt-10">
                <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-white/50">Completed ({done.length})</h2>
                <ul className="space-y-2">
                  {done.map(r => (
                    <li key={r.id} className="flex items-center justify-between rounded-xl border border-white/5 bg-white/5 px-5 py-3">
                      <span className="text-white/80">{r.training?.title ?? 'Course'}</span>
                      <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
                        <CheckCircle size={12} />
                        {r.completed_at ? new Date(r.completed_at).toLocaleDateString() : 'Done'}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  )
}

import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, BookOpen, CheckCircle, Clock, Download, ListTodo, Search, Users } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { useIsAdmin } from '@/hooks/useIsAdmin'
import { csvCell } from '@/lib/csv'
import { formatDueDate } from '@/lib/due-date'
import { supabase } from '@/lib/supabase'
import {
  DUE_SOON_DAYS, daysUntilDue, dueLabel, effectiveStatus, isDueSoon, statusLabel, statusVariant,
} from '@/lib/training-status'
import { DashboardLayout } from '@/components/dashboard/DashboardLayout'
import { StatCard } from '@/components/ui/stat-card'
import { Badge } from '@/components/ui/badge'
import type { Employee, TrainingAssignment } from '@/lib/types'

type Person = Pick<Employee, 'id' | 'first_name' | 'last_name' | 'email' | 'department'>
type Row = TrainingAssignment & { person: Person; course: string }
type View = 'outstanding' | 'overdue' | 'due_soon' | 'completed'

const viewLabel: Record<View, string> = {
  outstanding: 'Outstanding',
  overdue: 'Overdue',
  due_soon: `Due in the next ${DUE_SOON_DAYS} days`,
  completed: 'Completed',
}

const emptyMessage: Record<View, string> = {
  outstanding: 'Nothing outstanding. Everyone is up to date.',
  overdue: 'Nothing is overdue.',
  due_soon: `Nothing is due in the next ${DUE_SOON_DAYS} days.`,
  completed: 'No training has been completed yet.',
}

function inView(row: Row, view: View): boolean {
  if (view === 'due_soon') return isDueSoon(row)
  const status = effectiveStatus(row)
  if (view === 'outstanding') return status !== 'completed'
  return status === view
}

// The API returns at most 1,000 rows per request, so read page by page.
const API_PAGE = 1000
async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>
): Promise<T[]> {
  const all: T[] = []
  for (let from = 0; ; from += API_PAGE) {
    const { data, error } = await page(from, from + API_PAGE - 1)
    if (error) throw new Error(error.message)
    const rows = (data as T[]) || []
    all.push(...rows)
    if (rows.length < API_PAGE) return all
  }
}

const ROWS_SHOWN = 50

export default function Dashboard() {
  const { organization } = useAuth()
  const isAdmin = useIsAdmin()
  const orgId = organization?.id
  const [people, setPeople] = useState<Person[]>([])
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [view, setView] = useState<View>('outstanding')
  const [search, setSearch] = useState('')
  const [department, setDepartment] = useState('')
  const [limit, setLimit] = useState(ROWS_SHOWN)

  const load = useCallback(async () => {
    if (!orgId) return
    setLoading(true)
    setError(false)
    try {
      const [employees, assignments] = await Promise.all([
        fetchAll<Person>((from, to) => supabase
          .from('employees')
          .select('id, first_name, last_name, email, department')
          .eq('org_id', orgId)
          .eq('status', 'active')
          .order('id')
          .range(from, to)),
        fetchAll<TrainingAssignment & { training: { title: string } | null }>((from, to) => supabase
          .from('training_assignments')
          .select('*, training:training_catalog(title)')
          .eq('org_id', orgId)
          .order('due_date')
          .order('id')
          .range(from, to)),
      ])
      const byId = new Map(employees.map(e => [e.id, e]))
      setPeople(employees)
      // Deactivated employees no longer owe any training, so leave them out.
      setRows(assignments.flatMap(({ training, ...a }) => {
        const person = byId.get(a.employee_id)
        return person ? [{ ...a, person, course: training?.title ?? 'Course' }] : []
      }))
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }, [orgId])

  useEffect(() => {
    load()
  }, [load])

  const count = (v: View) => rows.filter(r => inView(r, v)).length
  const peopleIn = (v: View) => new Set(rows.filter(r => inView(r, v)).map(r => r.employee_id)).size
  const peopleText = (n: number) => `${n} ${n === 1 ? 'employee' : 'employees'}`

  const completed = count('completed')
  const completedPct = rows.length > 0 ? Math.round((completed / rows.length) * 100) : 0
  const assignedIds = new Set(rows.map(r => r.employee_id))
  const unassigned = people.filter(p => !assignedIds.has(p.id)).length

  const tiles: { view: View; title: string; value: number; trend: string; icon: typeof Clock }[] = [
    { view: 'outstanding', title: 'Outstanding', value: count('outstanding'), trend: peopleText(peopleIn('outstanding')), icon: ListTodo },
    { view: 'overdue', title: 'Overdue', value: count('overdue'), trend: peopleText(peopleIn('overdue')), icon: AlertTriangle },
    { view: 'due_soon', title: `Due in ${DUE_SOON_DAYS} days`, value: count('due_soon'), trend: peopleText(peopleIn('due_soon')), icon: Clock },
    { view: 'completed', title: 'Completed', value: completed, trend: `${completedPct}% of ${rows.length} assigned`, icon: CheckCircle },
  ]

  const departments = [...new Set(people.map(p => p.department).filter(Boolean))].sort()
  const query = search.trim().toLowerCase()
  const filtered = rows.filter(r =>
    inView(r, view) &&
    (!department || r.person.department === department) &&
    (!query || `${r.person.first_name} ${r.person.last_name} ${r.person.email} ${r.course}`.toLowerCase().includes(query))
  )
  if (view === 'completed') {
    filtered.sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? ''))
  }

  const chooseView = (v: View) => {
    setView(v)
    setLimit(ROWS_SHOWN)
  }

  const exportCsv = () => {
    const lines = [
      ['Last Name', 'First Name', 'Email', 'Department', 'Training', 'Status', 'Due Date', 'Days Overdue', 'Completed'],
      ...filtered.map(r => {
        const status = effectiveStatus(r)
        return [
          r.person.last_name, r.person.first_name, r.person.email, r.person.department, r.course,
          statusLabel[status], r.due_date,
          status === 'overdue' ? Math.max(0, -daysUntilDue(r.due_date)) : '',
          r.completed_at ? new Date(r.completed_at).toLocaleDateString() : '',
        ]
      }),
    ].map(line => line.map(csvCell).join(','))
    const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `training-${view.replace('_', '-')}-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <DashboardLayout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Dashboard</h1>
        <p className="text-sm text-white/60">{organization?.name} — Training status</p>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand-accent border-t-transparent" />
        </div>
      ) : error ? (
        <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-400">
          Could not load your training status.{' '}
          <button onClick={load} className="underline hover:text-red-300">Try again</button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            {tiles.map(t => (
              <button
                key={t.view}
                onClick={() => chooseView(t.view)}
                aria-pressed={view === t.view}
                className="rounded-2xl text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent"
              >
                <StatCard
                  title={t.title}
                  value={t.value}
                  trend={t.trend}
                  icon={<t.icon size={20} />}
                  className={view === t.view ? 'h-full border-brand-accent/60' : 'h-full'}
                />
              </button>
            ))}
          </div>

          <p className="mt-4 flex flex-wrap items-center gap-x-2 text-sm text-white/60">
            <Users size={16} />
            {people.length} active {people.length === 1 ? 'employee' : 'employees'}
            {unassigned > 0 && (
              <span>
                · {unassigned} with no training assigned.
                {isAdmin && (
                  <Link to="/dashboard/training" className="ml-1 text-brand-accent hover:underline">Assign training</Link>
                )}
              </span>
            )}
          </p>

          <div className="mt-8 mb-4 flex items-center justify-between gap-4">
            <h2 className="text-lg font-semibold text-white">{viewLabel[view]} ({filtered.length})</h2>
            <button
              onClick={exportCsv}
              disabled={filtered.length === 0}
              className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm text-white/70 hover:bg-white/10 hover:text-white disabled:opacity-50"
            >
              <Download size={16} />
              Export CSV
            </button>
          </div>

          <div className="mb-4 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40" />
              <input
                type="text"
                aria-label="Search employees or training"
                placeholder="Search employees or training..."
                value={search}
                onChange={e => { setSearch(e.target.value); setLimit(ROWS_SHOWN) }}
                className="h-10 w-full rounded-lg border border-white/10 bg-white/5 pl-9 pr-3 text-sm text-white placeholder:text-white/40 focus:border-brand-accent/50 focus:outline-none"
              />
            </div>
            <select
              aria-label="Training status"
              value={view}
              onChange={e => chooseView(e.target.value as View)}
              className="h-10 rounded-lg border border-white/10 bg-brand-card px-3 text-sm text-white focus:border-brand-accent/50 focus:outline-none"
            >
              {(Object.keys(viewLabel) as View[]).map(v => <option key={v} value={v}>{viewLabel[v]}</option>)}
            </select>
            <select
              aria-label="Department"
              value={department}
              onChange={e => { setDepartment(e.target.value); setLimit(ROWS_SHOWN) }}
              className="h-10 rounded-lg border border-white/10 bg-brand-card px-3 text-sm text-white focus:border-brand-accent/50 focus:outline-none"
            >
              <option value="">All Departments</option>
              {departments.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>

          <div className="overflow-hidden rounded-2xl border border-white/10 bg-brand-card">
            {filtered.length === 0 ? (
              <div className="p-8 text-center text-white/50">
                <BookOpen size={40} className="mx-auto mb-3 opacity-40" />
                {rows.length === 0 ? (
                  <>
                    <p>No training assigned yet</p>
                    <p className="mt-1 text-sm">Add employees and assign training to get started</p>
                  </>
                ) : (
                  <p>{query || department ? 'No training matches your filters.' : emptyMessage[view]}</p>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-white/10 text-left text-xs uppercase tracking-wider text-white/50">
                      <th className="px-4 py-3">Employee</th>
                      <th className="px-4 py-3">Department</th>
                      <th className="px-4 py-3">Training</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">{view === 'completed' ? 'Completed' : 'Due'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {filtered.slice(0, limit).map(r => {
                      const status = effectiveStatus(r)
                      return (
                        <tr key={r.id} className="hover:bg-white/5">
                          <td className="px-4 py-3 text-sm">
                            <div className="font-medium text-white">{r.person.first_name} {r.person.last_name}</div>
                            <div className="text-xs text-white/50">{r.person.email}</div>
                          </td>
                          <td className="px-4 py-3 text-sm text-white/70">{r.person.department || '—'}</td>
                          <td className="px-4 py-3 text-sm text-white/70">{r.course}</td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <Badge variant={statusVariant[status]}>{statusLabel[status]}</Badge>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-sm text-white/70">
                            {status === 'completed' ? (
                              r.completed_at ? new Date(r.completed_at).toLocaleDateString() : '—'
                            ) : (
                              <>
                                <div>{formatDueDate(r.due_date)}</div>
                                <div className={`text-xs ${status === 'overdue' ? 'text-red-400' : isDueSoon(r) ? 'text-amber-400' : 'text-white/50'}`}>
                                  {dueLabel(r.due_date)}
                                </div>
                              </>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {filtered.length > limit && (
              <button
                onClick={() => setLimit(n => n + ROWS_SHOWN)}
                className="w-full border-t border-white/10 px-4 py-3 text-sm text-brand-accent hover:bg-white/5"
              >
                Show more ({filtered.length - limit} left)
              </button>
            )}
          </div>
        </>
      )}
    </DashboardLayout>
  )
}

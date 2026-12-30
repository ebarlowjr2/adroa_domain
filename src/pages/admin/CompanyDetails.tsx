import { Fragment, useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ChevronDown, ChevronRight } from 'lucide-react'
import { formatDueDate } from '@/lib/due-date'
import { supabase } from '@/lib/supabase'
import { dueLabel, effectiveStatus, statusLabel, statusVariant } from '@/lib/training-status'
import type { Organization } from '@/lib/types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { AdminLayout } from './AdminLayout'
import { percent, progressOf } from './data'
import type { CompanyDetail } from './data'

// Same defaults as create_organization(). Premium has no fixed number.
const PLAN_SEATS: Partial<Record<Organization['plan'], number>> = { free: 5, starter: 25 }

export default function CompanyDetails() {
  const { id } = useParams()
  return <AdminLayout><Company key={id} id={id!} /></AdminLayout>
}

function Company({ id }: { id: string }) {
  const [detail, setDetail] = useState<CompanyDetail | null>(null)
  const [error, setError] = useState('')
  const [openEmployee, setOpenEmployee] = useState('')

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_get_organization', { target_org: id })
    if (error) setError('Could not load this company. Please refresh the page.')
    else if (!data) setError('This company does not exist.')
    else setDetail(data as CompanyDetail)
  }, [id])

  useEffect(() => { load() }, [load])

  const back = (
    <Link to="/admin" className="mb-4 inline-flex items-center gap-1 text-sm text-white/60 hover:text-white">
      <ArrowLeft size={14} /> All companies
    </Link>
  )
  if (error) return <>{back}<p className="py-12 text-center text-red-400">{error}</p></>
  if (!detail) return <>{back}<p className="py-12 text-center text-white/60">Loading company...</p></>

  const { organization, members, employees, assignments } = detail
  const progress = progressOf(employees, assignments)

  return (
    <>
      {back}
      <div className="mb-6">
        <h1 className="flex items-center gap-3 text-2xl font-bold text-white">
          {organization.name}
          {organization.status !== 'active' && <Badge variant="danger">Deactivated</Badge>}
        </h1>
        <p className="text-sm text-white/60">
          {progress.seatsUsed} of {organization.seat_limit} seats used, {percent(progress)} of training completed,{' '}
          {progress.outstanding} outstanding ({progress.dueSoon} due soon, {progress.overdue} overdue)
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <ManageCompany key={organization.updated_at} organization={organization} seatsUsed={progress.seatsUsed} onSaved={load} />

        <section className="rounded-2xl border border-white/10 bg-brand-card p-5">
          <h2 className="mb-3 text-lg font-semibold text-white">Company admins</h2>
          <ul className="space-y-3">
            {members.map(m => (
              <li key={m.id} className="text-sm">
                <div className="break-all text-white">{m.email}</div>
                <div className="text-xs text-white/50">
                  <span className="capitalize">{m.role.replace('_', ' ')}</span>
                  {m.status !== 'active' && ', inactive'}
                  {', '}
                  {m.last_sign_in_at ? `last signed in ${new Date(m.last_sign_in_at).toLocaleDateString()}` : 'never signed in'}
                </div>
              </li>
            ))}
            {members.length === 0 && <li className="text-sm text-white/40">Nobody manages this company.</li>}
          </ul>
        </section>
      </div>

      <h2 className="mb-3 mt-8 text-lg font-semibold text-white">Employees</h2>
      <div className="overflow-x-auto rounded-2xl border border-white/10 bg-brand-card">
        {employees.length === 0 ? (
          <p className="p-8 text-center text-white/40">This company has not added any employees yet.</p>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="border-b border-white/10 text-left text-xs uppercase tracking-wider text-white/50">
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Login</th>
                <th className="px-4 py-3">Completed</th>
                <th className="px-4 py-3">Due soon</th>
                <th className="px-4 py-3">Overdue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {employees.map(emp => {
                const training = assignments.filter(a => a.employee_id === emp.id)
                const p = progressOf([{ id: emp.id, status: 'active' }], training)
                const open = openEmployee === emp.id
                return (
                  <Fragment key={emp.id}>
                    <tr className="text-sm text-white/70 hover:bg-white/5">
                      <td className="px-4 py-3">
                        <button
                          onClick={() => setOpenEmployee(open ? '' : emp.id)}
                          aria-expanded={open}
                          className="flex items-center gap-2 text-left font-medium text-white hover:text-brand-accent"
                        >
                          {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                          {emp.first_name} {emp.last_name}
                          {emp.status !== 'active' && <Badge variant="outline">Inactive</Badge>}
                        </button>
                        <div className="ml-[22px] text-xs text-white/50">{emp.email}</div>
                      </td>
                      <td className="px-4 py-3">{emp.department || '—'}</td>
                      <td className="px-4 py-3">{emp.has_login ? 'Yes' : 'Not yet'}</td>
                      <td className="px-4 py-3">{p.completed} of {p.total}</td>
                      <td className="px-4 py-3">{p.dueSoon}</td>
                      <td className={`px-4 py-3 ${p.overdue ? 'font-medium text-red-400' : ''}`}>{p.overdue}</td>
                    </tr>
                    {open && (
                      <tr className="bg-white/[0.02]">
                        <td colSpan={6} className="px-4 py-3 pl-[38px]">
                          {training.length === 0 ? (
                            <p className="text-sm text-white/40">No training assigned.</p>
                          ) : (
                            <ul className="space-y-2">
                              {training.map(a => {
                                const status = effectiveStatus(a)
                                return (
                                  <li key={a.id} className="flex flex-wrap items-center gap-3 text-sm text-white/70">
                                    <span className="text-white">{a.training_title}</span>
                                    <Badge variant={statusVariant[status]}>{statusLabel[status]}</Badge>
                                    <span className="text-xs text-white/50">
                                      {a.completed_at
                                        ? `Completed ${new Date(a.completed_at).toLocaleDateString()}`
                                        : `${formatDueDate(a.due_date)}, ${dueLabel(a.due_date).toLowerCase()}`}
                                    </span>
                                  </li>
                                )
                              })}
                            </ul>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </>
  )
}

function ManageCompany({ organization, seatsUsed, onSaved }: {
  organization: Organization
  seatsUsed: number
  onSaved: () => Promise<void>
}) {
  const [plan, setPlan] = useState(organization.plan)
  const [seats, setSeats] = useState(String(organization.seat_limit))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [confirming, setConfirming] = useState(false)
  const active = organization.status === 'active'
  const changed = plan !== organization.plan || Number(seats) !== organization.seat_limit

  const update = async (next: { plan: string; seats: number; status: string }) => {
    setSaving(true)
    setError('')
    const { error } = await supabase.rpc('admin_update_organization', {
      target_org: organization.id,
      new_plan: next.plan,
      new_seat_limit: next.seats,
      new_status: next.status,
    })
    if (error) setError(error.message)
    else await onSaved()
    setSaving(false)
    setConfirming(false)
  }

  const savePlan = (e: FormEvent) => {
    e.preventDefault()
    update({ plan, seats: Number(seats), status: organization.status })
  }
  const setStatus = (status: string) =>
    update({ plan: organization.plan, seats: organization.seat_limit, status })

  return (
    <section className="rounded-2xl border border-white/10 bg-brand-card p-5">
      <h2 className="mb-3 text-lg font-semibold text-white">Plan and access</h2>
      <form onSubmit={savePlan} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Select
            id="plan"
            label="Plan"
            value={plan}
            onChange={e => {
              const next = e.target.value as Organization['plan']
              setPlan(next)
              const usual = PLAN_SEATS[next]
              if (usual) setSeats(String(usual))
            }}
          >
            <option value="free">Free</option>
            <option value="starter">Starter</option>
            <option value="premium">Premium</option>
          </Select>
          <Input id="seats" type="number" min={1} max={100000} step={1} required label="Seats"
            value={seats} onChange={e => setSeats(e.target.value)} />
        </div>
        <p className="text-xs text-white/50">You can set any number of seats on any plan. Nothing is charged.</p>
        {Number(seats) < seatsUsed && (
          <p className="text-xs text-amber-400">
            {seatsUsed} seats are in use. Current employees stay, but the company can't add more.
          </p>
        )}
        {error && <p className="text-sm text-red-400">{error}</p>}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={saving || !changed}>{saving ? 'Saving...' : 'Save'}</Button>
          {active ? (
            <Button type="button" variant="outline" disabled={saving} onClick={() => setConfirming(true)}>Deactivate company</Button>
          ) : (
            <Button type="button" variant="outline" disabled={saving} onClick={() => setStatus('active')}>Reactivate company</Button>
          )}
        </div>
      </form>

      <Dialog open={confirming} onClose={() => setConfirming(false)}>
        <DialogHeader><DialogTitle>Deactivate {organization.name}?</DialogTitle></DialogHeader>
        <p className="text-sm text-white/70">
          Its admins lose the dashboard and its employees no longer see their assigned training here.
          Nothing is deleted, and you can reactivate it at any time.
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="outline" onClick={() => setConfirming(false)}>Cancel</Button>
          <Button variant="destructive" disabled={saving} onClick={() => setStatus('suspended')}>Deactivate</Button>
        </div>
      </Dialog>
    </section>
  )
}

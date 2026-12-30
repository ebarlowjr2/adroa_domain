import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Building2, CheckCircle, Clock, Search, Users } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { Badge } from '@/components/ui/badge'
import { StatCard } from '@/components/ui/stat-card'
import { AdminLayout } from './AdminLayout'
import { percent, progressOf } from './data'
import type { CompanySummary } from './data'

export default function Companies() {
  return <AdminLayout><CompanyList /></AdminLayout>
}

function CompanyList() {
  const [companies, setCompanies] = useState<CompanySummary[] | null>(null)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [show, setShow] = useState('')

  useEffect(() => {
    supabase.rpc('admin_list_organizations').then(({ data, error }) => {
      if (error) setError('Could not load companies. Please refresh the page.')
      else setCompanies(data as CompanySummary[])
    })
  }, [])

  if (error) return <p className="py-12 text-center text-red-400">{error}</p>
  if (!companies) return <p className="py-12 text-center text-white/60">Loading companies...</p>

  const rows = companies.map(company => ({ company, progress: progressOf(company.employees, company.assignments) }))
  const live = rows.filter(r => r.company.status === 'active')
  const sum = (pick: (r: (typeof rows)[number]) => number) => live.reduce((n, r) => n + pick(r), 0)
  const completed = sum(r => r.progress.completed)
  const total = sum(r => r.progress.total)

  const visible = rows.filter(({ company, progress }) => {
    const matchesSearch = `${company.name} ${company.owner_email ?? ''}`.toLowerCase().includes(search.trim().toLowerCase())
    const matchesShow =
      !show ||
      (show === 'overdue' && progress.overdue > 0) ||
      (show === 'full' && progress.seatsUsed >= company.seat_limit) ||
      (show === 'deactivated' && company.status !== 'active')
    return matchesSearch && matchesShow
  })

  return (
    <>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Companies</h1>
        <p className="text-sm text-white/60">Every customer, their seats and their training. Totals cover active companies.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard title="Active companies" value={live.length} icon={<Building2 size={20} />} />
        <StatCard title="Seats used" value={sum(r => r.progress.seatsUsed)} icon={<Users size={20} />}
          trend={`of ${sum(r => r.company.seat_limit)}`} />
        <StatCard title="Completed" value={percent({ completed, total })} icon={<CheckCircle size={20} />}
          trend={`${completed} of ${total}`} />
        <StatCard title="Due soon" value={sum(r => r.progress.dueSoon)} icon={<Clock size={20} />} />
        <StatCard title="Overdue" value={sum(r => r.progress.overdue)} icon={<AlertTriangle size={20} />} />
      </div>

      <div className="mb-4 mt-8 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40" />
          <input
            type="text"
            aria-label="Search companies"
            placeholder="Search by company or owner email..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="h-10 w-full rounded-lg border border-white/10 bg-white/5 pl-9 pr-3 text-sm text-white placeholder:text-white/40 focus:border-brand-accent/50 focus:outline-none"
          />
        </div>
        <select
          aria-label="Filter companies"
          value={show}
          onChange={e => setShow(e.target.value)}
          className="h-10 rounded-lg border border-white/10 bg-white/5 px-3 text-sm text-white focus:border-brand-accent/50 focus:outline-none"
        >
          <option value="">All companies</option>
          <option value="overdue">With overdue training</option>
          <option value="full">Out of seats</option>
          <option value="deactivated">Deactivated</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-white/10 bg-brand-card">
        {visible.length === 0 ? (
          <p className="p-8 text-center text-white/40">
            {companies.length === 0 ? 'No companies have signed up yet.' : 'No companies match.'}
          </p>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="border-b border-white/10 text-left text-xs uppercase tracking-wider text-white/50">
                <th className="px-4 py-3">Company</th>
                <th className="px-4 py-3">Plan</th>
                <th className="px-4 py-3">Seats</th>
                <th className="px-4 py-3">Completed</th>
                <th className="px-4 py-3">Outstanding</th>
                <th className="px-4 py-3">Due soon</th>
                <th className="px-4 py-3">Overdue</th>
                <th className="px-4 py-3">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {visible.map(({ company, progress }) => (
                <tr key={company.id} className="text-sm text-white/70 hover:bg-white/5">
                  <td className="px-4 py-3">
                    <Link to={`/admin/companies/${company.id}`} className="font-medium text-white hover:text-brand-accent">
                      {company.name}
                    </Link>
                    {company.status !== 'active' && <Badge variant="danger" className="ml-2">Deactivated</Badge>}
                    <div className="text-xs text-white/50">{company.owner_email ?? 'No owner'}</div>
                  </td>
                  <td className="px-4 py-3 capitalize">{company.plan}</td>
                  <td className={`px-4 py-3 ${progress.seatsUsed >= company.seat_limit ? 'text-amber-400' : ''}`}>
                    {progress.seatsUsed} of {company.seat_limit}
                  </td>
                  <td className="px-4 py-3">{percent(progress)}</td>
                  <td className="px-4 py-3">{progress.outstanding}</td>
                  <td className="px-4 py-3">{progress.dueSoon}</td>
                  <td className={`px-4 py-3 ${progress.overdue ? 'font-medium text-red-400' : ''}`}>{progress.overdue}</td>
                  <td className="whitespace-nowrap px-4 py-3">{new Date(company.created_at).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  )
}

import { useMemo, useState } from 'react'
import { Upload } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { parseCsv, csvCell } from '@/lib/csv'
import { Button } from '@/components/ui/button'
import { Dialog, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { sendWelcomeEmails } from '@/services/invites'
import type { Employee, Organization } from '@/lib/types'

type Field = 'first_name' | 'last_name' | 'email' | 'department' | 'job_title' | 'manager_email'

const HEADER_ALIASES: Record<string, Field> = {
  first_name: 'first_name', firstname: 'first_name', first: 'first_name', given_name: 'first_name',
  last_name: 'last_name', lastname: 'last_name', last: 'last_name', surname: 'last_name', family_name: 'last_name',
  email: 'email', email_address: 'email', work_email: 'email', e_mail: 'email',
  department: 'department', dept: 'department', team: 'department',
  job_title: 'job_title', title: 'job_title', role: 'job_title', position: 'job_title',
  manager_email: 'manager_email', manager: 'manager_email', supervisor_email: 'manager_email',
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type ParsedRow = Record<Field, string>
interface Skipped { line: number; reason: string }

function normalizeHeader(h: string): string {
  return h.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
}

function downloadTemplate() {
  const header = ['first_name', 'last_name', 'email', 'department', 'job_title', 'manager_email']
  const sample = ['Jane', 'Smith', 'jane.smith@example.com', 'Finance', 'Accountant', 'boss@example.com']
  const blob = new Blob([[header, sample].map(r => r.map(csvCell).join(',')).join('\n')], { type: 'text/csv' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'employees-template.csv'
  a.click()
  URL.revokeObjectURL(url)
}

interface Props {
  open: boolean
  onClose: () => void
  onImported: () => void
  organization: Organization
  employees: Employee[]
}

export function ImportEmployeesDialog({ open, onClose, onImported, organization, employees }: Props) {
  const [fileName, setFileName] = useState('')
  const [rows, setRows] = useState<ParsedRow[]>([])
  const [skipped, setSkipped] = useState<Skipped[]>([])
  const [parseError, setParseError] = useState('')
  const [importing, setImporting] = useState(false)
  const [result, setResult] = useState('')

  const activeCount = employees.filter(e => e.status === 'active').length
  const seatsLeft = Math.max(0, organization.seat_limit - activeCount)
  const overLimit = rows.length > seatsLeft

  const reset = () => {
    setFileName('')
    setRows([])
    setSkipped([])
    setParseError('')
    setResult('')
  }

  const close = () => {
    reset()
    onClose()
  }

  const existingEmails = useMemo(
    () => new Set(employees.map(e => e.email.trim().toLowerCase())),
    [employees],
  )

  const handleFile = async (file: File) => {
    reset()
    setFileName(file.name)
    if (file.size > 1_000_000) {
      setParseError('That file is over 1 MB. Split it into smaller files.')
      return
    }
    const grid = parseCsv(await file.text())
    if (grid.length < 2) {
      setParseError('The file needs a header row and at least one employee.')
      return
    }

    const header = grid[0].map(h => HEADER_ALIASES[normalizeHeader(h)])
    for (const required of ['first_name', 'last_name', 'email'] as Field[]) {
      if (!header.includes(required)) {
        setParseError(`Missing a "${required}" column. Download the template to see the expected columns.`)
        return
      }
    }

    const ok: ParsedRow[] = []
    const bad: Skipped[] = []
    const seen = new Set<string>()

    grid.slice(1).forEach((cells, i) => {
      const line = i + 2
      const r: ParsedRow = { first_name: '', last_name: '', email: '', department: '', job_title: '', manager_email: '' }
      header.forEach((f, col) => {
        if (f) r[f] = (cells[col] ?? '').trim().slice(0, 200)
      })
      r.email = r.email.toLowerCase()
      r.manager_email = r.manager_email.toLowerCase()

      if (!r.first_name || !r.last_name) return bad.push({ line, reason: 'missing first or last name' })
      if (!EMAIL_RE.test(r.email)) return bad.push({ line, reason: `invalid email "${r.email}"` })
      if (existingEmails.has(r.email)) return bad.push({ line, reason: `${r.email} is already an employee` })
      if (seen.has(r.email)) return bad.push({ line, reason: `${r.email} appears twice in the file` })
      if (r.manager_email && !EMAIL_RE.test(r.manager_email)) r.manager_email = ''
      seen.add(r.email)
      ok.push(r)
    })

    setRows(ok)
    setSkipped(bad)
  }

  const handleImport = async () => {
    if (rows.length === 0 || overLimit) return
    setImporting(true)
    const { data, error } = await supabase
      .from('employees')
      .insert(rows.map(r => ({ ...r, org_id: organization.id, status: 'active' })))
      .select('id')
    if (error) {
      setImporting(false)
      setParseError(error.message)
      return
    }
    const imported = `Imported ${rows.length} employee${rows.length === 1 ? '' : 's'}.`
    onImported()
    const emails = await sendWelcomeEmails(data.map(e => e.id))
    setImporting(false)
    setResult(`${imported} ${emails.message}`)
    setRows([])
  }

  return (
    <Dialog open={open} onClose={close} className="max-w-2xl">
      <DialogHeader>
        <DialogTitle>Import employees from CSV</DialogTitle>
      </DialogHeader>

      <div className="space-y-4 text-sm">
        <p className="text-white/60">
          Columns: <code>first_name</code>, <code>last_name</code>, <code>email</code> (required), plus
          optional <code>department</code>, <code>job_title</code>, <code>manager_email</code>.{' '}
          <button type="button" onClick={downloadTemplate} className="text-brand-accent hover:underline">
            Download template
          </button>
        </p>

        <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 bg-white/5 p-6 text-white/70 hover:border-brand-accent/50">
          <Upload size={20} />
          <span>{fileName || 'Choose a .csv file'}</span>
          <input
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={e => {
              const f = e.target.files?.[0]
              if (f) handleFile(f)
              e.target.value = ''
            }}
          />
        </label>

        {parseError && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-red-400">{parseError}</div>
        )}
        {result && (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-emerald-400">{result}</div>
        )}

        {rows.length > 0 && (
          <div>
            <p className="mb-2 text-white">
              {rows.length} employee{rows.length === 1 ? '' : 's'} ready to import.{' '}
              <span className="text-white/50">{seatsLeft} seat{seatsLeft === 1 ? '' : 's'} left on your plan.</span>
            </p>
            {overLimit && (
              <p className="mb-2 text-amber-400">
                That's more than your remaining seats. Remove {rows.length - seatsLeft} row
                {rows.length - seatsLeft === 1 ? '' : 's'} or upgrade your plan.
              </p>
            )}
            <div className="max-h-56 overflow-auto rounded-lg border border-white/10">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-brand-bg text-white/50">
                  <tr><th className="p-2">Name</th><th className="p-2">Email</th><th className="p-2">Department</th><th className="p-2">Title</th></tr>
                </thead>
                <tbody>
                  {rows.map(r => (
                    <tr key={r.email} className="border-t border-white/5 text-white/80">
                      <td className="p-2">{r.first_name} {r.last_name}</td>
                      <td className="p-2">{r.email}</td>
                      <td className="p-2">{r.department}</td>
                      <td className="p-2">{r.job_title}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {skipped.length > 0 && (
          <div>
            <p className="mb-1 text-white/70">{skipped.length} row{skipped.length === 1 ? '' : 's'} skipped:</p>
            <ul className="max-h-32 overflow-auto text-xs text-white/50">
              {skipped.map(s => <li key={s.line}>Line {s.line}: {s.reason}</li>)}
            </ul>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={close}>{result ? 'Done' : 'Cancel'}</Button>
          {!result && (
            <Button type="button" onClick={handleImport} disabled={rows.length === 0 || overLimit || importing}>
              {importing ? 'Importing...' : `Import ${rows.length || ''}`.trim()}
            </Button>
          )}
        </div>
      </div>
    </Dialog>
  )
}

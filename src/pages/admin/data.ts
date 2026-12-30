import { effectiveStatus, isDueSoon } from '@/lib/training-status'
import type { Employee, Organization, OrganizationMember, TrainingAssignment } from '@/lib/types'

// Shapes returned by the admin_* functions in supabase/platform_admin.sql.

type AssignmentSummary = Pick<TrainingAssignment, 'id' | 'employee_id' | 'status' | 'due_date'>

export interface CompanySummary extends Organization {
  owner_email: string | null
  employees: Pick<Employee, 'id' | 'status'>[]
  assignments: AssignmentSummary[]
}

export interface CompanyDetail {
  organization: Organization
  members: (Pick<OrganizationMember, 'id' | 'role' | 'status'> & {
    email: string
    last_sign_in_at: string | null
  })[]
  employees: (Pick<Employee, 'id' | 'first_name' | 'last_name' | 'email' | 'department' | 'job_title' | 'status'> & {
    has_login: boolean
  })[]
  assignments: (AssignmentSummary & { completed_at: string | null; training_title: string })[]
}

export interface Progress {
  seatsUsed: number
  total: number
  completed: number
  outstanding: number
  dueSoon: number
  overdue: number
}

// Inactive employees hold no seat and their training is no longer expected.
export function progressOf(employees: Pick<Employee, 'id' | 'status'>[], assignments: AssignmentSummary[]): Progress {
  const active = new Set(employees.filter(e => e.status === 'active').map(e => e.id))
  const counted = assignments.filter(a => active.has(a.employee_id))
  const completed = counted.filter(a => effectiveStatus(a) === 'completed').length
  return {
    seatsUsed: active.size,
    total: counted.length,
    completed,
    outstanding: counted.length - completed,
    dueSoon: counted.filter(a => isDueSoon(a)).length,
    overdue: counted.filter(a => effectiveStatus(a) === 'overdue').length,
  }
}

export function percent(p: Pick<Progress, 'completed' | 'total'>): string {
  return p.total ? `${Math.round((p.completed / p.total) * 100)}%` : '—'
}

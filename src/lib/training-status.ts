import { dueDateEnd } from '@/lib/due-date'
import type { TrainingAssignment } from '@/lib/types'

export type TrainingStatus = TrainingAssignment['status']
type Assignment = Pick<TrainingAssignment, 'status' | 'due_date'>

// Nothing flips the stored status to 'overdue' when a due date passes, so work
// it out on read. A course that was started but not finished in time is late too.
export function effectiveStatus(a: Assignment, now = new Date()): TrainingStatus {
  if (a.status === 'completed' || a.status === 'overdue') return a.status
  return dueDateEnd(a.due_date) < now ? 'overdue' : a.status
}

// Whole calendar days until the due date: 0 is today, negative is past.
export function daysUntilDue(dueDate: string, now = new Date()): number {
  const [y, m, d] = dueDate.split('-').map(Number)
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((Date.UTC(y, m - 1, d) - today) / 86_400_000)
}

export const DUE_SOON_DAYS = 7

export function isDueSoon(a: Assignment, now = new Date()): boolean {
  const status = effectiveStatus(a, now)
  return status !== 'completed' && status !== 'overdue' && daysUntilDue(a.due_date, now) <= DUE_SOON_DAYS
}

export function dueLabel(dueDate: string, now = new Date()): string {
  const days = daysUntilDue(dueDate, now)
  if (days === 0) return 'Due today'
  const n = Math.abs(days)
  const unit = n === 1 ? 'day' : 'days'
  return days < 0 ? `${n} ${unit} overdue` : `Due in ${n} ${unit}`
}

export const statusLabel: Record<TrainingStatus, string> = {
  assigned: 'Not started',
  in_progress: 'In progress',
  completed: 'Completed',
  overdue: 'Overdue',
}

export const statusVariant: Record<TrainingStatus, 'default' | 'success' | 'warning' | 'danger'> = {
  assigned: 'default',
  in_progress: 'warning',
  completed: 'success',
  overdue: 'danger',
}

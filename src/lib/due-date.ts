// due_date is a plain date (YYYY-MM-DD). new Date('2027-01-08') means midnight
// UTC, which is still the 7th in US time zones, so read it as local time.

export function formatDueDate(dueDate: string): string {
  return new Date(`${dueDate}T00:00:00`).toLocaleDateString()
}

// An assignment stays on time through the end of its due day.
export function dueDateEnd(dueDate: string): Date {
  return new Date(`${dueDate}T23:59:59`)
}

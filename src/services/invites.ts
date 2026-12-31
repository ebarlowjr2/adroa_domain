import { supabase } from '@/lib/supabase'

export interface InviteResult { ok: boolean; message: string }

/** Email employees that they were added, with a link to their training. Never throws. */
export async function sendWelcomeEmails(employeeIds: string[]): Promise<InviteResult> {
  const many = employeeIds.length > 1
  try {
    const { data: { session } } = await supabase.auth.getSession()
    const res = await fetch('/api/invite-employees', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session?.access_token ?? ''}`,
      },
      body: JSON.stringify({ employeeIds }),
    })
    const body = (await res.json()) as { sent?: number; failed?: number; skipped?: number; error?: string }
    if (!res.ok) return { ok: false, message: `${body.error || 'The welcome email could not be sent'}.` }

    const { sent = 0, failed = 0, skipped = 0 } = body
    if (!failed && !skipped) {
      return { ok: true, message: many ? `${sent} welcome emails sent.` : 'Welcome email sent.' }
    }
    const reason = failed
      ? 'Check the address, then try the envelope button next to their name.'
      : 'They were emailed in the last 10 minutes, or your company reached its daily limit. Try again later.'
    return {
      ok: false,
      message: many
        ? `${sent} of ${employeeIds.length} welcome emails sent. For the rest, use the envelope button next to their name later.`
        : `The welcome email was not sent. ${reason}`,
    }
  } catch {
    return { ok: false, message: 'The welcome email could not be sent. Try the envelope button next to their name.' }
  }
}

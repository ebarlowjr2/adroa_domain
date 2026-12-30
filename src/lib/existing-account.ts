import type { User } from '@supabase/supabase-js'

// When the address already has a confirmed account, Supabase answers signUp()
// with a normal-looking user, but one with no identities, and sends no email.
// Without this check people wait for a confirmation that never arrives.
export function isExistingAccount(user: User | null | undefined): boolean {
  return !!user && Array.isArray(user.identities) && user.identities.length === 0
}

export const EXISTING_ACCOUNT_MESSAGE =
  'This email already has an account, so no confirmation email was sent. Sign in instead, or use "Forgot password?" on the sign-in page.'

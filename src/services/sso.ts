import { supabase } from '@/lib/supabase'

const LEARNHOUSE_PUBLIC_URL = import.meta.env.VITE_LEARNHOUSE_PUBLIC_URL || 'https://learn.adroadomain.com'

/**
 * Open a LearnHouse page, signed in as the current user when SSO is available.
 *
 * The SSO token is minted by the /api/sso server function, which checks the
 * user's Supabase session. The signing secret never ships to the browser.
 * If SSO is unavailable, the page opens without SSO and LearnHouse asks the
 * user to sign in.
 */
export async function openWithSso(redirectPath: string): Promise<void> {
  // Open the tab synchronously so popup blockers allow it, then navigate it.
  const tab = window.open('about:blank', '_blank')
  const fallbackUrl = `${LEARNHOUSE_PUBLIC_URL}${redirectPath}`
  let url = fallbackUrl

  try {
    const { data: { session } } = await supabase.auth.getSession()
    if (session?.access_token) {
      const res = await fetch('/api/sso', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ redirect: redirectPath }),
      })
      if (res.ok) {
        const data = (await res.json()) as { url?: string }
        if (data.url) url = data.url
      }
    }
  } catch {
    // Fall through to the non-SSO URL.
  }

  if (tab) {
    tab.opener = null
    tab.location.href = url
  } else {
    window.open(url, '_blank', 'noopener')
  }
}

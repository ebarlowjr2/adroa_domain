import { useEffect, useRef } from 'react'

// Cloudflare Turnstile CAPTCHA widget.
//
// Supabase Auth verifies the token server-side once CAPTCHA protection is
// turned on (Authentication > Attack Protection). Tokens are single-use, so
// the parent should remount this component (change its `key`) after every
// submit attempt to get a fresh one.
//
// If VITE_TURNSTILE_SITE_KEY is not set the widget renders nothing and the
// forms behave as before.

export const TURNSTILE_SITE_KEY: string = import.meta.env.VITE_TURNSTILE_SITE_KEY || ''
export const captchaEnabled = TURNSTILE_SITE_KEY !== ''

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

interface TurnstileApi {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string
  remove: (widgetId: string) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

let scriptPromise: Promise<void> | null = null

function loadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve()
  if (scriptPromise) return scriptPromise
  scriptPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = SCRIPT_SRC
    s.async = true
    s.defer = true
    s.onload = () => resolve()
    s.onerror = () => {
      scriptPromise = null
      reject(new Error('Failed to load CAPTCHA'))
    }
    document.head.appendChild(s)
  })
  return scriptPromise
}

export function Turnstile({ onToken }: { onToken: (token: string | null) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const onTokenRef = useRef(onToken)
  onTokenRef.current = onToken

  useEffect(() => {
    if (!captchaEnabled) return
    let widgetId: string | null = null
    let cancelled = false
    onTokenRef.current(null)

    loadScript()
      .then(() => {
        if (cancelled || !ref.current || !window.turnstile) return
        widgetId = window.turnstile.render(ref.current, {
          sitekey: TURNSTILE_SITE_KEY,
          theme: 'dark',
          callback: (token: string) => onTokenRef.current(token),
          'expired-callback': () => onTokenRef.current(null),
          'error-callback': () => onTokenRef.current(null),
        })
      })
      .catch(() => onTokenRef.current(null))

    return () => {
      cancelled = true
      if (widgetId && window.turnstile) window.turnstile.remove(widgetId)
    }
  }, [])

  if (!captchaEnabled) return null
  return <div ref={ref} className="flex justify-center" />
}

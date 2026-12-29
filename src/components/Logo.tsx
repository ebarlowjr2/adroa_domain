import { Link } from 'react-router-dom'

/** Shield mark used in the favicon and site headers. */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="#122035" />
      <path
        d="M32 9 50 16v14c0 12.5-7.6 21.6-18 25-10.4-3.4-18-12.5-18-25V16Z"
        fill="none"
        stroke="#00aff1"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <path
        d="M24.5 41 32 22l7.5 19M27.3 34h9.4"
        fill="none"
        stroke="#ffffff"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export default function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2.5" aria-label="Adroa Domain home">
      <LogoMark />
      <span className="text-lg font-bold tracking-wide text-white">
        Adroa <span className="text-brand-accent">Domain</span>
      </span>
    </Link>
  )
}

import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import Logo from '@/components/Logo'
import Footer from '@/components/Footer'

export default function LegalLayout({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle?: string
  children: ReactNode
}) {
  return (
    <div className="relative min-h-screen overflow-hidden bg-brand-bg">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_60%_at_70%_10%,rgba(0,175,241,0.12),transparent_60%)]" />
      <header className="container relative mx-auto flex items-center justify-between px-6 py-6">
        <Logo />
        <Link
          to="/org/login"
          className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm text-white hover:bg-white/10"
        >
          Dashboard Login
        </Link>
      </header>
      <main className="container relative mx-auto max-w-3xl px-6 pb-8 pt-10">
        <h1 className="text-3xl font-extrabold text-white md:text-4xl">{title}</h1>
        {subtitle && <p className="mt-3 text-white/50">{subtitle}</p>}
        <div className="legal mt-10 space-y-8 leading-relaxed text-white/75">{children}</div>
      </main>
      <Footer />
    </div>
  )
}

export function Section({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold text-white">{heading}</h2>
      {children}
    </section>
  )
}

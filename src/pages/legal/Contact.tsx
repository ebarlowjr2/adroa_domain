import { Link } from 'react-router-dom'
import { Mail, Building2, GraduationCap, ArrowRight } from 'lucide-react'
import LegalLayout from './LegalLayout'
import { SITE } from '@/config/site'

const cards = [
  {
    icon: Building2,
    title: 'Training for your business',
    body: 'Questions about plans, enrolling your team, or offering Adroa Domain to your clients as an MSP or MSSP.',
  },
  {
    icon: GraduationCap,
    title: 'Learner support',
    body: 'Trouble signing in, a course that will not load, or a missing certificate. Include the email you signed up with.',
  },
]

export default function Contact() {
  return (
    <LegalLayout
      title="Contact us"
      subtitle={`${SITE.name} is run by ${SITE.company}. We usually reply within one business day.`}
    >
      <div className="grid gap-5 md:grid-cols-2">
        {cards.map((c) => (
          <div key={c.title} className="rounded-2xl border border-white/10 bg-brand-card p-6">
            <div className="mb-4 inline-flex rounded-xl bg-brand-accent/10 p-2.5">
              <c.icon size={20} className="text-brand-accent" />
            </div>
            <h2 className="font-semibold text-white">{c.title}</h2>
            <p className="mt-2 text-sm text-white/60">{c.body}</p>
          </div>
        ))}
      </div>

      <a
        href={`mailto:${SITE.contactEmail}`}
        className="flex items-center justify-between rounded-2xl border border-brand-accent/30 bg-gradient-to-r from-brand-accent/10 to-transparent p-6 transition-colors hover:border-brand-accent/60"
      >
        <span className="flex items-center gap-3">
          <Mail size={20} className="text-brand-accent" />
          <span className="text-lg font-medium text-white">{SITE.contactEmail}</span>
        </span>
        <ArrowRight size={18} className="text-brand-accent" />
      </a>

      <p className="text-sm text-white/50">
        Already a customer? Sign in to your{' '}
        <Link to="/org/login" className="text-brand-accent hover:underline">
          dashboard
        </Link>{' '}
        or go to the{' '}
        <a href={SITE.trainingPortalUrl} className="text-brand-accent hover:underline">
          training portal
        </a>
        .
      </p>
    </LegalLayout>
  )
}

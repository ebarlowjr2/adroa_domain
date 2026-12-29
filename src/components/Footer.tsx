import { Link } from 'react-router-dom'
import { LogoMark } from '@/components/Logo'
import { SITE } from '@/config/site'

export default function Footer() {
  return (
    <footer className="container mx-auto mt-16 px-6 py-10 text-sm text-brand-neutral-300">
      <div className="flex flex-col items-start justify-between gap-6 border-t border-white/10 pt-8 md:flex-row md:items-center">
        <div className="flex items-center gap-3">
          <LogoMark size={24} />
          <div>
            © {new Date().getFullYear()} {SITE.company}. {SITE.name} is a {SITE.company} service.
          </div>
        </div>
        <nav className="flex flex-wrap gap-x-5 gap-y-2">
          <a href={SITE.trainingPortalUrl} className="transition-colors duration-200 hover:text-brand-accent">
            Training Portal
          </a>
          <Link to="/privacy" className="transition-colors duration-200 hover:text-brand-accent">
            Privacy
          </Link>
          <Link to="/terms" className="transition-colors duration-200 hover:text-brand-accent">
            Terms
          </Link>
          <Link to="/contact" className="transition-colors duration-200 hover:text-brand-accent">
            Contact
          </Link>
        </nav>
      </div>
    </footer>
  )
}

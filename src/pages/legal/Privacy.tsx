import LegalLayout, { Section } from './LegalLayout'
import { SITE } from '@/config/site'

export default function Privacy() {
  return (
    <LegalLayout title="Privacy Policy" subtitle={`Last updated ${SITE.legalLastUpdated}`}>
      <p>
        {SITE.name} is a cybersecurity training service operated by {SITE.company} ("we", "us"). This policy
        explains what information we collect when you use adroadomain.com and our training portal at
        learn.adroadomain.com, how we use it, and the choices you have.
      </p>

      <Section heading="Information we collect">
        <ul className="list-disc space-y-2 pl-6">
          <li>
            <strong className="text-white">Account details:</strong> your name, email address and password (stored
            in hashed form). For organization accounts, we also collect the organization name, company size and
            selected plan.
          </li>
          <li>
            <strong className="text-white">Employee records:</strong> when an organization administrator adds
            employees, we store the names, email addresses, roles and departments they provide.
          </li>
          <li>
            <strong className="text-white">Training activity:</strong> courses assigned, started and completed,
            quiz results, completion dates and certificates earned.
          </li>
          <li>
            <strong className="text-white">Certification tracking:</strong> if you use the Certification Manager,
            the certifications, continuing education credits and training activities you choose to log.
          </li>
          <li>
            <strong className="text-white">Technical data:</strong> basic logs such as IP address, browser type
            and pages requested, used to keep the service secure and working.
          </li>
        </ul>
      </Section>

      <Section heading="How we use it">
        <ul className="list-disc space-y-2 pl-6">
          <li>To create and secure your account and sign you in to the training portal.</li>
          <li>To deliver courses and record your progress and completions.</li>
          <li>To give organization administrators completion and readiness reports for their own employees.</li>
          <li>To send service emails, such as account confirmations and training assignments.</li>
          <li>To detect abuse, fix problems and improve the service.</li>
        </ul>
        <p>We do not sell your personal information, and we do not use it for third-party advertising.</p>
      </Section>

      <Section heading="Who can see your information">
        <p>
          If your employer or managed service provider enrolled you, administrators of that organization can see
          your name, email, assigned training and completion status. Other organizations cannot.
        </p>
        <p>
          We use service providers to run the platform, including hosting, database and authentication providers.
          They process data only on our behalf. We may also disclose information when required by law.
        </p>
      </Section>

      <Section heading="Retention and security">
        <p>
          We keep account and training records while the account is active, so that completion history is
          available for compliance and audit purposes. Data is encrypted in transit, access is restricted by
          role, and organizations can only reach their own records.
        </p>
      </Section>

      <Section heading="Your choices">
        <p>
          You can ask us to access, correct or delete your personal information by emailing{' '}
          <a href={`mailto:${SITE.contactEmail}`} className="text-brand-accent hover:underline">
            {SITE.contactEmail}
          </a>
          . If your account belongs to an organization, we may ask that organization's administrator to confirm
          the request.
        </p>
      </Section>

      <Section heading="Changes">
        <p>
          We may update this policy as the service changes. We will post the new version here and update the date
          at the top.
        </p>
      </Section>
    </LegalLayout>
  )
}

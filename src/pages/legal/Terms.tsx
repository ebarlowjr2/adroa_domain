import LegalLayout, { Section } from './LegalLayout'
import { Link } from 'react-router-dom'
import { SITE } from '@/config/site'

export default function Terms() {
  return (
    <LegalLayout title="Terms of Service" subtitle={`Last updated ${SITE.legalLastUpdated}`}>
      <p>
        These terms apply to your use of {SITE.name}, including adroadomain.com and the training portal at
        learn.adroadomain.com, provided by {SITE.company}. By creating an account or using the service, you agree
        to them.
      </p>

      <Section heading="Accounts">
        <p>
          You are responsible for keeping your login details confidential and for activity under your account.
          Organization administrators are responsible for the employees they invite and for having the right to
          share their information with us.
        </p>
      </Section>

      <Section heading="Acceptable use">
        <ul className="list-disc space-y-2 pl-6">
          <li>Do not share accounts or resell access to course content.</li>
          <li>Do not attempt to break, overload or gain unauthorized access to the service.</li>
          <li>
            Hands-on labs are for learning inside the environments we provide. Do not use the techniques taught
            against systems you do not own or have written permission to test.
          </li>
        </ul>
      </Section>

      <Section heading="Course content and certificates">
        <p>
          Course material is owned by {SITE.company} or its licensors and is licensed to you for your own training.
          Certificates of completion confirm that a course was completed on the platform. They are not a
          professional license or an industry certification.
        </p>
      </Section>

      <Section heading="Plans and billing">
        <p>
          Free plans are offered as described at signup. Paid plans, where applicable, are billed as agreed at
          purchase or in your agreement with your managed service provider.
        </p>
      </Section>

      <Section heading="Disclaimer">
        <p>
          Training reduces risk but cannot guarantee that a security incident will not occur. The service is
          provided "as is", and to the extent permitted by law we are not liable for indirect or consequential
          losses arising from its use.
        </p>
      </Section>

      <Section heading="Privacy">
        <p>
          How we handle personal information is described in our{' '}
          <Link to="/privacy" className="text-brand-accent hover:underline">
            Privacy Policy
          </Link>
          .
        </p>
      </Section>

      <Section heading="Contact">
        <p>
          Questions about these terms:{' '}
          <a href={`mailto:${SITE.contactEmail}`} className="text-brand-accent hover:underline">
            {SITE.contactEmail}
          </a>
          .
        </p>
      </Section>
    </LegalLayout>
  )
}

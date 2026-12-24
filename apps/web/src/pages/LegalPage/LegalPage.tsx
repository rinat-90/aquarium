import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { SiteFooter } from '../../components/SiteFooter/SiteFooter';
import { CONTACT_EMAIL } from '../../config/contact';
import { formatDate, t } from '../../i18n';
import './LegalPage.css';

export function ContactLink() {
  return <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;
}

type Props = { title: string; updated: string; children: ReactNode };

/** A plain page to read, open to everyone. */
export function LegalPage({ title, updated, children }: Props) {
  return (
    <div className="legal-page">
      <header className="legal-page__bar">
        <Link to="/">
          <img src="/drawarium-header.webp" alt="Drawarium" width={720} height={195} />
        </Link>
      </header>
      <main>
        <h1>{title}</h1>
        <p className="legal-page__updated">
          {t('Last updated {date}', {
            date: formatDate(updated, { dateStyle: 'long', timeZone: 'UTC' }),
          })}
        </p>
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}

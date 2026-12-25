import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { SiteFooter } from '../../components/SiteFooter/SiteFooter';
import { CONTACT_EMAIL } from '../../config/contact';
import './LegalPage.css';

export function ContactLink() {
  return <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;
}

/** Remove this from the Terms and Privacy pages on the day families can buy packs. */
export function PacksNotOnSale() {
  return (
    <p>
      <strong>Packs are not on sale yet.</strong> Everything in Drawarium is free today, and nothing
      here asks you to pay. This part describes how buying a pack will work.
    </p>
  );
}

type Props = { title: string; updated?: string; children: ReactNode };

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
        {updated && <p className="legal-page__updated">Last updated {updated}</p>}
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}

import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router';
import { SiteFooter } from '../../components/SiteFooter/SiteFooter';
import '../../components/ui/ui.css';
import './ColoringPages.css';

type Props = { title: string; className?: string; children: ReactNode };

/** A page open to everyone, with the logo at the top and the links at the bottom. */
export function ColoringLayout({ title, className, children }: Props) {
  useEffect(() => {
    const before = document.title;
    document.title = `${title} | Drawarium`;
    window.scrollTo(0, 0);
    return () => {
      document.title = before;
    };
  }, [title]);

  return (
    <div className="coloring">
      <header className="coloring__bar">
        <Link to="/">
          <img src="/drawarium-header.webp" alt="Drawarium" width={720} height={195} />
        </Link>
      </header>
      <main className={className}>{children}</main>
      <SiteFooter />
    </div>
  );
}

import type { ReactNode } from 'react';
import { Loading, Skeleton } from '../ui/Skeleton';

// The skeletons use the pages' own styles, so that nothing moves when the page takes over.
import '../AquariumRemote/AquariumRemote.css';
import '../AquariumWindow/AquariumWindow.css';
import '../AquariumAppearanceEditor/AquariumAppearanceEditor.css';
import '../Auth/AuthScreen.css';
import '../FishDrawing/FishDrawingCanvas.css';
import '../MakeFish/MakeFishOptions.css';
import '../PackWindow/PackWindow.css';
import '../../pages/AdminPage/AdminPage.css';
import '../../pages/AdminPage/packs/AdminPacks.css';
import '../../pages/AlbumPage/AlbumPage.css';
import '../../pages/AquariumsPage/AquariumsPage.css';
import '../../pages/ColoringPages/ColoringPages.css';
import '../../pages/DrawFishPage/DrawFishPage.css';
import '../../pages/LegalPage/LegalPage.css';
import '../../pages/ProfilePage/ProfilePage.css';
import '../../pages/ShopPage/ShopPage.css';
import '../../pages/TvManagerPage/TvManagerPage.css';
import '../../pages/TvPairPage/TvPairPage.css';
import '../../pages/VisitorsPage/VisitorsPage.css';
import './skeletons.css';

const times = (count: number, item: (index: number) => ReactNode) =>
  Array.from({ length: count }, (_, index) => item(index));

const line = (width: string) => <Skeleton shape="text" width={width} />;

const logo = <img src="/drawarium-header.webp" alt="" width={720} height={195} />;

/** A page's heading, while the code of the page itself is loading. */
function PageHead({ title }: { title: ReactNode }) {
  return (
    <div className="page-head">
      <h1>{title}</h1>
    </div>
  );
}

type Titled = {
  /** Shown while the page is not there to show its own heading. */
  title?: string;
};

export function AquariumsSkeleton({ title }: Titled) {
  return (
    <Loading label="Loading your aquariums…">
      {title && (
        <div className="page-head">
          <h1>{title}</h1>
          <Skeleton className="skeleton-button" />
        </div>
      )}
      <div className="aquariums-grid">
        {times(4, (index) => (
          <div key={index} className={`aquarium-card${index ? '' : ' aquarium-card--featured'}`}>
            <Skeleton shape="tank" className="aquarium-window" />
            <span className="aquarium-card__label">
              <strong>{line('8em')}</strong>
              <span>{line('3em')}</span>
            </span>
          </div>
        ))}
      </div>
    </Loading>
  );
}

export function AlbumSkeleton({ title }: Titled) {
  return (
    <Loading label="Opening the album…">
      {title && <PageHead title={title} />}
      <div className="album-month">
        <h2>{line('8em')}</h2>
        <ul>
          {times(10, (index) => (
            <li key={index} className="album-fish">
              <Skeleton className="album-sheet" />
              <strong>{line('60%')}</strong>
              <span>{line('80%')}</span>
            </li>
          ))}
        </ul>
      </div>
    </Loading>
  );
}

export function MakeFishSkeleton({ title }: Titled) {
  return (
    <Loading label="Loading your aquariums…">
      {title && <PageHead title={title} />}
      <ul className="make-fish">
        {times(3, (index) => (
          <li key={index} className="make-fish__option">
            <Skeleton className="skeleton-make-fish" />
            <span className="make-fish__text">
              <strong>{line('8em')}</strong>
              <span>{line('12em')}</span>
            </span>
          </li>
        ))}
      </ul>
    </Loading>
  );
}

export function TvManagerSkeleton({ title }: Titled) {
  return (
    <Loading label="Looking for your TV…" className={title && 'tv-manager'}>
      {title && <PageHead title={title} />}
      <div className="tv-connect">
        <div className="tv-picture">
          <div className="tv-picture__screen">
            <Skeleton shape="tank" className="aquarium-window" />
          </div>
        </div>
        <div>
          <div className="skeleton-list">
            <span>{line('90%')}</span>
            <span>{line('75%')}</span>
            <span>{line('65%')}</span>
          </div>
          <Skeleton className="skeleton-button skeleton-button--after-list" />
        </div>
      </div>
    </Loading>
  );
}

/** Aquariums to pick from, for a TV. */
export function TvChoicesSkeleton() {
  return (
    <Loading label="Checking your account…" className="tv-choices">
      {times(3, (index) => (
        <div key={index} className="tv-choices__item">
          <Skeleton shape="tank" className="aquarium-window" />
          <span className="tv-choices__label">
            <strong>{line('7em')}</strong>
          </span>
        </div>
      ))}
    </Loading>
  );
}

export function TvPairSkeleton() {
  return (
    <main className="tv-pair">
      <section className="tv-pair__content">
        <h1>Connect your TV</h1>
        <TvChoicesSkeleton />
      </section>
    </main>
  );
}

export function TvScannerSkeleton() {
  return (
    <div className="tv-qr-overlay">
      <div className="tv-qr-panel">
        <Loading label="Opening the scanner…">
          <div className="tv-qr-heading">
            <h2>Scan the TV code</h2>
            <Skeleton className="skeleton-icon-button" />
          </div>
          <Skeleton className="tv-qr-camera" />
          <p className="tv-qr-status">{line('70%')}</p>
        </Loading>
      </div>
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <Loading label="Loading your profile…" className="profile-page">
      <div className="profile-head">
        <Skeleton shape="round" className="profile-avatar" />
        <div>
          <h1>{line('6em')}</h1>
          <p>{line('13em')}</p>
        </div>
      </div>
      {times(2, (index) => (
        <div key={index} className="profile-row">
          <span className="ui-label">{line('3em')}</span>
          <Skeleton className="skeleton-field" />
        </div>
      ))}
      <Skeleton className="skeleton-button" />
    </Loading>
  );
}

export function VisitorsSkeleton({ title }: Titled) {
  return (
    <Loading label="Loading the numbers…" className={title && 'visitors'}>
      {title && <PageHead title={title} />}
      {title && <Skeleton className="visitors__period skeleton-segments" />}
      <p className="visitors__total">{line('6em')}</p>
      <Skeleton className="visitors__chart" />
      <div className="skeleton-list visitors__table">
        {times(6, (index) => (
          <span key={index}>{line('100%')}</span>
        ))}
      </div>
    </Loading>
  );
}

export function ShopSkeleton({ title }: Titled) {
  return (
    <Loading label="Opening the shop…">
      {title && <PageHead title={title} />}
      <ul className="shop">
        {times(3, (index) => (
          <li key={index} className="shop__pack">
            <Skeleton className="pack-scene shop__scene" />
            <strong>{line('50%')}</strong>
            <span>{line('80%')}</span>
          </li>
        ))}
      </ul>
    </Loading>
  );
}

export function AdminPacksSkeleton({ title }: Titled) {
  return (
    <Loading label="Loading the packs…">
      {title && <PageHead title={title} />}
      <ul className="admin-packs">
        {times(3, (index) => (
          <li key={index} className="admin-packs__pack">
            <Skeleton className="admin-packs__picture" />
            <span>
              <strong>{line('8em')}</strong>
              {line('12em')}
            </span>
          </li>
        ))}
      </ul>
    </Loading>
  );
}

export function PackEditorSkeleton() {
  return (
    <Loading label="Opening the pack…">
      <PageHead title={line('6em')} />
      <Skeleton width="100%" height={48} />
      <h2>{line('5em')}</h2>
      <div className="look-grid pack-editor__themes">
        {times(8, (index) => (
          <Skeleton key={index} className="look-choice__art" />
        ))}
      </div>
    </Loading>
  );
}

/** The pages for the owner of the site. Its navigation shows only once the server has said yes. */
export function AdminSkeleton({ path }: { path: string }) {
  if (path === '/admin/packs') return <AdminPacksSkeleton title="Packs" />;
  if (path.startsWith('/admin/packs/')) return <PackEditorSkeleton />;
  if (path === '/admin/visitors') return <VisitorsSkeleton title="Visitors" />;
  if (path === '/admin' || path === '/admin/families')
    return <AdminListSkeleton title="Families" />;
  if (path === '/admin/shared-fish') return <AdminListSkeleton title="Shared fish" />;
  if (path === '/admin/payments') return <AdminListSkeleton title="Payments" />;
  return <AdminListSkeleton />;
}

export function AdminListSkeleton({ title }: Titled) {
  return (
    <Loading label="Loading…" className={title && 'admin'}>
      {title && <PageHead title={title} />}
      <div className="skeleton-list">
        {times(6, (index) => (
          <span key={index}>{line('100%')}</span>
        ))}
      </div>
    </Loading>
  );
}

const editorSection = (key: string, content: ReactNode, className = '') => (
  <div key={key} className={`fish-editor__section ${className}`}>
    <h2>{line('4em')}</h2>
    {content}
  </div>
);

const swatches = (count: number) => (
  <div className="fish-editor__palette">
    {times(count, (index) => (
      <Skeleton key={index} shape="round" className="fish-editor__swatch" />
    ))}
  </div>
);

/** The page to draw on, or the 3D fish to paint, with its tools. */
export function FishEditorSkeleton({ mode = 'draw' }: { mode?: 'draw' | 'color-3d' }) {
  return (
    <Loading label="Loading…" className="fish-studio__content">
      <div className="fish-editor" data-mode={mode} data-step="make">
        <div className="fish-editor__workspace">
          <div className="fish-editor__stage">
            {mode === 'draw' ? (
              <Skeleton className="fish-editor__canvas-wrap" />
            ) : (
              <Skeleton shape="tank" className="fish-editor__3d-stage skeleton-3d-stage" />
            )}
          </div>
          <div className="fish-editor__sidebar">
            <div className="fish-editor__make">
              {mode === 'draw' ? (
                <>
                  {editorSection(
                    'page',
                    <Skeleton className="skeleton-segments" />,
                    'fish-editor__section--page',
                  )}
                  {editorSection('color', swatches(10), 'fish-editor__section--colors')}
                  {editorSection('brush', <Skeleton className="skeleton-segments" />)}
                  {editorSection(
                    'tools',
                    <Skeleton className="skeleton-field" />,
                    'fish-editor__section--tools',
                  )}
                </>
              ) : (
                <>
                  {editorSection(
                    'fish',
                    <div className="fish-editor__species">
                      {times(6, (index) => (
                        <Skeleton key={index} height={96} />
                      ))}
                    </div>,
                  )}
                  {editorSection('body', swatches(10))}
                  {editorSection('fins', swatches(10))}
                </>
              )}
            </div>
            <div className="fish-editor__actions">
              <Skeleton height={52} />
            </div>
          </div>
        </div>
      </div>
    </Loading>
  );
}

type StudioProps = { title: string; mode?: 'draw' | 'color-3d' };

/** A full-screen page for making a fish. */
export function StudioSkeleton({ title, mode }: StudioProps) {
  return (
    <main className="fish-studio">
      <div className="ui-page-bar" aria-hidden="true">
        <Skeleton className="skeleton-icon-button" />
        <h1>{title}</h1>
      </div>
      <FishEditorSkeleton mode={mode} />
    </main>
  );
}

export function ScanSkeleton() {
  return (
    <main className="fish-studio">
      <Loading label="Loading…">
        <div className="ui-page-bar">
          <Skeleton className="skeleton-icon-button" />
          <h1>Scan a drawing</h1>
        </div>
        <div className="skeleton-scan">
          <Skeleton className="skeleton-segments skeleton-scan__choice" />
          <div className="skeleton-scan__source">
            <Skeleton className="skeleton-scan__picture" />
            <div className="skeleton-list">
              <span>{line('90%')}</span>
              <Skeleton height={52} />
              <Skeleton height={52} />
            </div>
          </div>
        </div>
      </Loading>
    </main>
  );
}

type SceneProps = {
  /** Covers the box it is in instead of the whole screen. */
  inside?: boolean;
  /** Placeholders for what lies over the water, unless the page shows it already. */
  over?: 'owner' | 'guest';
};

/** The living aquarium, before there is anything to show in it. */
export function SceneSkeleton({ inside = false, over }: SceneProps) {
  return (
    <Loading
      label="Loading the aquarium…"
      className={`skeleton-scene${inside ? ' skeleton-scene--inside' : ''}`}
    >
      <Skeleton shape="tank" />
      {over === 'owner' && (
        <>
          <Skeleton shape="round" className="skeleton-scene__back" />
          <Skeleton className="skeleton-scene__actions" />
        </>
      )}
      {over === 'guest' && (
        <>
          <Skeleton className="skeleton-scene__guest-name" />
          <Skeleton className="skeleton-scene__guest-action" />
        </>
      )}
    </Loading>
  );
}

/** The phone view of an aquarium, below its header. */
export function RemoteBodySkeleton() {
  return (
    <Loading label="Loading the aquarium…" className="skeleton-remote">
      <Skeleton shape="tank" className="aquarium-remote__loading" />
      <div className="aquarium-remote__main">
        <Skeleton className="skeleton-remote__action" />
        <Skeleton className="skeleton-remote__action" />
      </div>
      <div>
        {times(4, (index) => (
          <div key={index} className="skeleton-remote__row">
            <Skeleton width={22} height={22} />
            {line('7em')}
          </div>
        ))}
      </div>
    </Loading>
  );
}

/** A phone and a computer show an aquarium differently. */
export function AquariumSkeleton() {
  return (
    <>
      <div className="skeleton-wide">
        <SceneSkeleton over="owner" />
      </div>
      <div className="skeleton-phone">
        <div className="aquarium-remote">
          <div className="aquarium-remote__header">
            <Skeleton className="skeleton-icon-button" />
          </div>
          <RemoteBodySkeleton />
        </div>
      </div>
    </>
  );
}

const AUTH_FIELDS: Record<string, number> = {
  '/signup': 3,
  '/forgot-password': 1,
  '/verify-email': 0,
};

const authForm = (pathname: string) => (
  <>
    <h1>{line('6em')}</h1>
    <p className="auth-lead">{line('80%')}</p>
    <div className="skeleton-auth-form">
      {(pathname === '/login' || pathname === '/signup') && (
        <>
          <Skeleton className="skeleton-button" />
          <p className="auth-or">or</p>
        </>
      )}
      {times(AUTH_FIELDS[pathname] ?? 2, (index) => (
        <div key={index}>
          <span className="ui-label">{line('6em')}</span>
          <Skeleton className="skeleton-field" />
        </div>
      ))}
      {pathname === '/login' && <p className="auth-forgot">{line('8em')}</p>}
      <Skeleton className="skeleton-button" />
    </div>
    <p className="auth-switch">{line('12em')}</p>
  </>
);

/** The form alone. The aquarium beside it is there already. */
export function AuthFormSkeleton({ pathname }: { pathname: string }) {
  return <Loading label="Loading…">{authForm(pathname)}</Loading>;
}

export function AuthSkeleton({ pathname }: { pathname: string }) {
  return (
    <Loading label="Loading…" className="auth-page">
      <div className="auth-view">
        <Skeleton shape="tank" className="skeleton-auth-view" />
      </div>
      <div className="auth-side">
        <div className="auth-content">
          <span className="auth-logo">{logo}</span>
          {authForm(pathname)}
        </div>
      </div>
    </Loading>
  );
}

export function LegalSkeleton({ title }: { title: string }) {
  return (
    <Loading label="Loading…" className="legal-page">
      <div className="legal-page__bar">{logo}</div>
      {/* Its styles need the tag. */}
      <main>
        <h1>{title}</h1>
        <p className="legal-page__updated">{line('14em')}</p>
        {times(3, (section) => (
          <div key={section}>
            <h2>{line('10em')}</h2>
            <p>
              {line('100%')}
              {line('96%')}
              {line('60%')}
            </p>
          </div>
        ))}
      </main>
    </Loading>
  );
}

export function FeedbackSkeleton({ title }: { title: string }) {
  return (
    <Loading label="Loading…" className="legal-page">
      <div className="legal-page__bar">{logo}</div>
      <main>
        <h1>{title}</h1>
        <p className="legal-page__updated">{line('16em')}</p>
        <Skeleton width="100%" height={150} />
        <h2>{line('14em')}</h2>
        <Skeleton width="100%" height={50} />
        <h2>{line('12em')}</h2>
        <Skeleton width="100%" height={50} />
      </main>
    </Loading>
  );
}

export function ColoringPagesSkeleton() {
  return (
    <Loading label="Loading…" className="coloring">
      <div className="coloring__bar">{logo}</div>
      <main>
        <h1>Free sea animal coloring pages</h1>
        <p className="coloring__lead">{line('100%')}</p>
        <div className="coloring__grid coloring__grid--all">
          {times(9, (index) => (
            <div key={index}>
              <Skeleton className="coloring__paper" />
              {line('6em')}
            </div>
          ))}
        </div>
      </main>
    </Loading>
  );
}

export function ColoringPageSkeleton() {
  return (
    <Loading label="Loading…" className="coloring">
      <div className="coloring__bar">{logo}</div>
      <main className="coloring__one">
        <Skeleton className="coloring__sheet" />
        <div className="coloring__words">
          <h1>{line('9em')}</h1>
          <p>
            {line('100%')}
            {line('70%')}
          </p>
          <Skeleton className="skeleton-button" />
        </div>
      </main>
    </Loading>
  );
}

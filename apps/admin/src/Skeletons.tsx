import type { ReactNode } from 'react';
import { Loading, Skeleton } from '@aquarium/web/src/components/ui/Skeleton';

// The skeletons use the pages' own styles, so that nothing moves when the page takes over.
import '@aquarium/web/src/components/AquariumAppearanceEditor/AquariumAppearanceEditor.css';
import '@aquarium/web/src/components/skeletons/skeletons.css';
import './packs/AdminPacks.css';
import './pages/VisitorsPage.css';

const times = (count: number, item: (index: number) => ReactNode) =>
  Array.from({ length: count }, (_, index) => item(index));

const line = (width: string) => <Skeleton shape="text" width={width} />;

export function VisitorsSkeleton() {
  return (
    <Loading label="Loading the numbers…">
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

export function AdminPacksSkeleton() {
  return (
    <Loading label="Loading the packs…">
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
      <div className="page-head">
        <h1>{line('6em')}</h1>
      </div>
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

export function AdminListSkeleton() {
  return (
    <Loading label="Loading…">
      <div className="skeleton-list">
        {times(6, (index) => (
          <span key={index}>{line('100%')}</span>
        ))}
      </div>
    </Loading>
  );
}

import { Link } from 'react-router';
import { adminApi } from '../../lib/admin-api';
import { AdminFishGrid } from './AdminFishGrid';
import { nameOf } from './admin-text';
import { Parts } from './Parts';
import { useParts } from './useParts';

/** The only drawings that people outside a family can see, so the ones worth looking after. */
export function SharedFishPage() {
  const parts = useParts(adminApi.sharedFish);

  return (
    <>
      <div className="page-head">
        <h1>Shared fish</h1>
        <p>Anyone with the link can see these.</p>
      </div>
      <Parts parts={parts} empty="Nobody shares a fish right now.">
        {({ items }) => (
          <AdminFishGrid
            fish={items}
            describe={({ owner }) => (
              <>
                <Link to={`/admin/families/${encodeURIComponent(owner.id)}`}>{nameOf(owner)}</Link>
                {owner.blockedAt && ', blocked'}
              </>
            )}
            onChange={parts.reload}
          />
        )}
      </Parts>
    </>
  );
}

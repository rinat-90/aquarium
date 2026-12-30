import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { PackScene, packSummary, PackWindow } from '../../components/PackWindow/PackWindow';
import { ShopSkeleton } from '../../components/skeletons/PageSkeletons';
import { Button } from '../../components/ui/Button';
import { readPackReturn, withoutPackReturn } from '../../lib/pack-trial';
import { usePacks } from '../../lib/packs-api';
import { ErrorPage } from '../ErrorPage/ErrorPage';
import './ShopPage.css';

/** All packs in one place. Children come here too, so prices are only inside a pack. */
export function ShopPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const packs = usePacks();
  // Stripe, Google and Apple bring the person back to the pack they were getting.
  const [shownId, setShownId] = useState(searchParams.get('pack'));
  const shown = packs.packs.find((pack) => pack.id === shownId);

  if (packs.status === 'loaded' && !packs.open) return <ErrorPage notFound />;

  return (
    <>
      <header className="page-head">
        <h1>Shop</h1>
      </header>

      {packs.status === 'failed' ? (
        <div className="page-note" role="alert">
          <p>The shop didn&apos;t load. Check your connection and try again.</p>
          <Button onClick={() => void packs.refresh().catch(() => undefined)}>Try again</Button>
        </div>
      ) : packs.status === 'loading' ? (
        <ShopSkeleton />
      ) : packs.packs.length === 0 ? (
        <p className="page-note">There are no packs yet.</p>
      ) : (
        <ul className="shop">
          {packs.packs.map((pack) => (
            <li key={pack.id}>
              <button type="button" className="shop__pack" onClick={() => setShownId(pack.id)}>
                <span className="shop__scene">
                  <PackScene pack={pack} />
                </span>
                <strong>{pack.name}</strong>
                <span>{packs.owned.includes(pack.id) ? 'You have it' : packSummary(pack)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {shown && (
        <PackWindow
          key={shown.id}
          pack={shown}
          returnTo={`/shop?pack=${encodeURIComponent(shown.id)}`}
          cameBack={searchParams.has('pack') ? readPackReturn(searchParams) : null}
          lookOnly={packs.owned.includes(shown.id)}
          onGot={packs.refresh}
          onClose={() => {
            setShownId(null);
            setSearchParams(withoutPackReturn(searchParams), { replace: true });
          }}
        />
      )}
    </>
  );
}

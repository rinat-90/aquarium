import { Link } from 'react-router';
import { AdminPacksSkeleton } from '../../../components/skeletons/PageSkeletons';
import { packSummary } from '../../../components/PackWindow/PackWindow';
import { Button } from '../../../components/ui/Button';
import { formatPrice, packPicture } from '../../../lib/packs-api';
import { useAdminPacks } from './useAdminPacks';
import './AdminPacks.css';

const people = (count: number) =>
  count === 0 ? 'nobody has it' : count === 1 ? '1 person has it' : `${count} people have it`;

/** Every pack, in the shop or not. */
export function AdminPacksPage() {
  const { packs, failed, load } = useAdminPacks();

  return (
    <>
      <header className="page-head">
        <h1>Packs</h1>
        <Link className="ui-button ui-button--primary" to="/admin/packs/new">
          New pack
        </Link>
      </header>

      {failed ? (
        <div role="alert">
          <p>The packs didn&apos;t load. Check your connection and try again.</p>
          <Button variant="secondary" onClick={() => void load()}>
            Try again
          </Button>
        </div>
      ) : !packs ? (
        <AdminPacksSkeleton />
      ) : (
        <ul className="admin-packs">
          {packs.map((pack) => (
            <li key={pack.id}>
              <Link
                className="admin-packs__pack"
                to={`/admin/packs/${encodeURIComponent(pack.id)}`}
              >
                <img className="admin-packs__picture" src={packPicture(pack)} alt="" />
                <span>
                  <strong>{pack.name}</strong>
                  {packSummary(pack) || 'Empty'}
                </span>
                <span className="admin-packs__state">
                  <strong className={pack.published ? 'is-published' : undefined}>
                    {pack.published ? 'In the shop' : 'Hidden'}
                  </strong>
                  {formatPrice(pack.price)}, {people(pack.owners)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

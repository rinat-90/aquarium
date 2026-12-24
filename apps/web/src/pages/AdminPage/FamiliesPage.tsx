import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { adminApi, type Family } from '../../lib/admin-api';
import { countOf, dayOf, nameOf } from './admin-text';
import { Parts } from './Parts';
import { useParts } from './useParts';

const TYPING_PAUSE_MS = 300;

/** Every account, the newest first. */
export function FamiliesPage() {
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(typed.trim()), TYPING_PAUSE_MS);
    return () => window.clearTimeout(timer);
  }, [typed]);

  const load = useCallback((skip: number) => adminApi.families(search, skip), [search]);
  const parts = useParts(load);

  return (
    <>
      <div className="page-head">
        <h1>Families</h1>
        <input
          className="ui-input admin-search"
          type="search"
          aria-label="Search by name or email"
          placeholder="Name or email"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
        />
      </div>

      <Parts parts={parts} empty={search ? 'Nobody matches this.' : 'No accounts yet.'}>
        {({ total, items }) => (
          <table className="admin-table">
            <caption>{countOf(total, 'account', 'accounts')}</caption>
            <thead>
              <tr>
                <th scope="col">Family</th>
                <th scope="col">Fish</th>
                <th scope="col" className="admin-table__extra">
                  Joined
                </th>
                <th scope="col">Last used</th>
              </tr>
            </thead>
            <tbody>
              {items.map((family) => (
                <tr key={family.id}>
                  <th scope="row">
                    <Link to={`/admin/families/${encodeURIComponent(family.id)}`}>
                      {nameOf(family)}
                    </Link>
                    <span>{family.email}</span>
                    <FamilyState family={family} />
                  </th>
                  <td>{family.fishCount.toLocaleString()}</td>
                  <td className="admin-table__extra">{dayOf(family.createdAt)}</td>
                  <td>{family.lastUsedAt ? dayOf(family.lastUsedAt) : 'Never'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Parts>
    </>
  );
}

/** Said only when something is not as usual. */
function FamilyState({ family }: { family: Family }) {
  if (family.blockedAt) return <span className="admin-warning">Blocked</span>;
  if (!family.emailVerified) return <span className="admin-warning">Email not confirmed</span>;
  return null;
}

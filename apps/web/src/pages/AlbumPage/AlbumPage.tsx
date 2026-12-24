import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';

import { Button } from '../../components/ui/Button';
import { byMonth } from '../../lib/album';
import { aquariumApi, fishApi, type ApiAquarium, type ApiFish } from '../../lib/aquarium-api';
import { apiFishCredit } from '../../lib/fish-credit';
import { AlbumFishDetails } from './AlbumFishDetails';
import { AlbumPicture } from './AlbumPicture';

import { AlbumSkeleton } from '../../components/skeletons/PageSkeletons';
import { errorText, msg, t } from '../../i18n';
import './AlbumPage.css';

const FILTERS = [
  { id: 'all', label: msg('All'), shows: () => true },
  { id: 'swimming', label: msg('Swimming'), shows: (fish: ApiFish) => fish.aquariumId !== null },
  { id: 'resting', label: msg('Resting'), shows: (fish: ApiFish) => fish.aquariumId === null },
] as const;

/** Every fish this family made, also those that no longer swim anywhere. */
export function AlbumPage() {
  const navigate = useNavigate();
  const [album, setAlbum] = useState<{ fish: ApiFish[]; aquariums: ApiAquarium[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filterId, setFilterId] = useState<(typeof FILTERS)[number]['id']>('all');
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([fishApi.list(), aquariumApi.list()]).then(
      ([fish, aquariums]) => {
        if (!cancelled) setAlbum({ fish, aquariums });
      },
      (err: unknown) => {
        if (!cancelled) setError(errorText(err, t('Could not open the album.')));
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const fish = album?.fish ?? [];
  const resting = fish.filter((item) => item.aquariumId === null).length;
  // Nothing to choose while all of them swim, or none does.
  const canFilter = resting > 0 && resting < fish.length;
  const filter = canFilter ? FILTERS.find((item) => item.id === filterId)! : FILTERS[0];
  const opened = fish.find((item) => item.id === openId);

  const placeOf = (item: ApiFish) => {
    const home = album?.aquariums.find((aquarium) => aquarium.id === item.aquariumId);
    return home ? t('Swimming in {aquarium}', { aquarium: home.name }) : t('Resting##one fish');
  };

  return (
    <>
      <header className="page-head">
        <h1>{t('Album')}</h1>
        {canFilter && (
          <div
            className="ui-segments album-filter"
            role="group"
            aria-label={t('Which fish to show')}
          >
            {FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={item === filter}
                onClick={() => setFilterId(item.id)}
              >
                {t(item.label)}
              </button>
            ))}
          </div>
        )}
      </header>

      {error ? (
        <p className="ui-error page-note" role="alert">
          {error}
        </p>
      ) : !album ? (
        <AlbumSkeleton />
      ) : fish.length === 0 ? (
        <section className="album-empty">
          <h2>{t('The first page is waiting')}</h2>
          <p>{t('Every fish you make is kept here, even after it leaves its aquarium.')}</p>
          <Button onClick={() => navigate('/fish/create')}>{t('Make a fish')}</Button>
        </section>
      ) : (
        byMonth(fish.filter(filter.shows)).map((month) => (
          <section key={month.title} className="album-month">
            <h2>{month.title}</h2>
            <ul>
              {month.fish.map((item) => (
                <li key={item.id}>
                  <button type="button" className="album-fish" onClick={() => setOpenId(item.id)}>
                    <AlbumPicture fish={item} />
                    <strong>{item.name}</strong>
                    {apiFishCredit(item) && <span>{apiFishCredit(item)}</span>}
                    <span>{placeOf(item)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      {album && opened && (
        <AlbumFishDetails
          key={opened.id}
          fish={opened}
          aquariums={album.aquariums}
          onDeleted={(id) => setAlbum({ ...album, fish: fish.filter((item) => item.id !== id) })}
          onClose={() => setOpenId(null)}
        />
      )}
    </>
  );
}

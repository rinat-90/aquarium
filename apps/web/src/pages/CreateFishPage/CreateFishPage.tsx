import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';

import { aquariumApi, type ApiAquarium } from '../../lib/aquarium-api';

import { chooseAquarium } from '../../lib/choose-aquarium';

import { MakeFishOptions } from '../../components/MakeFish/MakeFishOptions';

import { MakeFishSkeleton } from '../../components/skeletons/PageSkeletons';
import { errorText, t } from '../../i18n';
import './CreateFishPage.css';

export function CreateFishPage() {
  const [searchParams] = useSearchParams();

  const aquariumId = searchParams.get('aquariumId');

  const [aquariums, setAquariums] = useState<ApiAquarium[]>([]);
  const [selectedAquariumId, setSelectedAquariumId] = useState(aquariumId);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadAquariums() {
      setLoading(true);
      setError(null);

      try {
        const items = await aquariumApi.list();

        if (cancelled) return;

        setAquariums(items);
      } catch (err) {
        if (!cancelled) {
          setError(errorText(err, t('Failed to load aquariums')));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadAquariums();

    return () => {
      cancelled = true;
    };
  }, []);

  // Follow the address when it names another aquarium.
  useEffect(() => {
    if (aquariumId) {
      setSelectedAquariumId(aquariumId);
    }
  }, [aquariumId]);

  const validAquariumId = chooseAquarium(aquariums, selectedAquariumId);

  return (
    <>
      <header className="page-head">
        <h1>{t('Add a fish')}</h1>

        {/* With a single aquarium there is nothing to choose. */}
        {aquariums.length > 1 && (
          <div className="create-fish-destination">
            <label htmlFor="create-fish-aquarium">{t('It will live in')}</label>
            <select
              id="create-fish-aquarium"
              className="ui-native-select"
              value={validAquariumId}
              onChange={(event) => setSelectedAquariumId(event.target.value)}
            >
              {aquariums.map((aquarium) => (
                <option key={aquarium.id} value={aquarium.id}>
                  {aquarium.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </header>

      {error && (
        <p className="ui-error page-note" role="alert">
          {error}
        </p>
      )}

      {!loading && !error && aquariums.length === 0 && (
        <p className="page-note">
          {t('Your fish needs an aquarium first.')}{' '}
          <Link to="/aquariums">{t('Create an aquarium')}</Link>
        </p>
      )}

      {loading ? <MakeFishSkeleton /> : <MakeFishOptions aquariumId={validAquariumId || null} />}
    </>
  );
}

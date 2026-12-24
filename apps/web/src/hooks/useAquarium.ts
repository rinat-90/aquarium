import { useCallback, useEffect, useState } from 'react';
import { aquariumApi, type AquariumAmbience, type ApiAquarium } from '../lib/aquarium-api';
import { socket } from '../lib/socket';
import { errorText, t } from '../i18n';

export function useAquarium(aquariumId?: string) {
  const [aquariums, setAquariums] = useState<ApiAquarium[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const aquarium = aquariums.find((item) => item.id === aquariumId) ?? null;

  const refreshAquariums = useCallback(async () => {
    setError(null);

    try {
      const items = await aquariumApi.list();
      setAquariums(items);
      return items;
    } catch (err) {
      setError(errorText(err, t('Failed to load aquariums')));
      throw err;
    }
  }, []);

  /** Shows the change at once and takes it back when it cannot be saved. */
  const changeAmbience = useCallback(async (id: string, changes: AquariumAmbience) => {
    const show = (shown: AquariumAmbience) =>
      setAquariums((items) => items.map((item) => (item.id === id ? { ...item, ...shown } : item)));

    show(changes);
    try {
      await aquariumApi.setAmbience(id, changes);
    } catch (err) {
      // Both are on or off.
      show(
        Object.fromEntries(
          Object.entries(changes).map(([setting, value]) => [setting, !value]),
        ) as AquariumAmbience,
      );
      throw err;
    }
  }, []);

  // A save from Expo (or another browser) should refresh the aquarium record,
  // not just the fish collection. The room subscription lives in useLiveAquariumFish.
  useEffect(() => {
    if (!aquariumId) return;
    let active = true;
    const changed = (event: { aquariumId: string }) => {
      if (event.aquariumId !== aquariumId) return;
      void aquariumApi
        .get(aquariumId)
        .then((updated) => {
          if (!active) return;
          setAquariums((items) => items.map((item) => (item.id === aquariumId ? updated : item)));
        })
        .catch((error) => console.warn('[Aquarium] Live appearance refresh failed', error));
    };
    // Shared socket; the aquarium room is joined by useLiveAquariumFish.
    socket.on('aquarium:changed', changed);
    return () => {
      active = false;
      socket.off('aquarium:changed', changed);
    };
  }, [aquariumId]);

  useEffect(() => {
    let cancelled = false;

    async function initialize() {
      setLoading(true);
      setError(null);

      try {
        const items = await aquariumApi.list();

        if (!cancelled) {
          setAquariums(items);
        }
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

    void initialize();

    return () => {
      cancelled = true;
    };
  }, []);

  return {
    aquarium,
    aquariums,
    loading,
    error,
    /** The list loaded, and this aquarium is not in it. */
    notFound: !loading && !error && !aquarium,
    refreshAquariums,
    changeAmbience,
  };
}

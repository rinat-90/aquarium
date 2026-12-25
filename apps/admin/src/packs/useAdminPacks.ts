import { useCallback, useEffect, useState } from 'react';
import { adminPacksApi, type AdminPack } from '../lib/admin-packs-api';
import { reportError } from '@aquarium/web/src/lib/report-error';

/** Null while loading. */
export function useAdminPacks() {
  const [packs, setPacks] = useState<AdminPack[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setPacks(await adminPacksApi.list());
    } catch (error) {
      reportError(error);
      setFailed(true);
    }
  }, []);

  useEffect(() => void load(), [load]);

  return { packs, failed, load };
}

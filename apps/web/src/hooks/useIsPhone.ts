import { useSyncExternalStore } from 'react';

/**
 * A phone, also when it is turned on its side. There it is as wide as a small
 * computer window, but much lower. The styles that go with it use the same words.
 */
const PHONE =
  '(max-width: 767px), (pointer: coarse) and (max-width: 1000px) and (max-height: 500px)';

const query = () => window.matchMedia(PHONE);

function listen(onChange: () => void) {
  const media = query();
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

export const useIsPhone = (): boolean => useSyncExternalStore(listen, () => query().matches);

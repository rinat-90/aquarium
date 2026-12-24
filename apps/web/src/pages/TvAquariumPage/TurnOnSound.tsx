import { useEffect, useState } from 'react';

import { Icon } from '../../components/ui/Icon';
import { t } from '../../i18n';

const SHOWN_MS = 30_000;

/**
 * Browsers keep a page silent until somebody presses something. Any button on
 * the remote will do, so this only says it, and does not stay over the fish.
 */
export function TurnOnSound() {
  const [shown, setShown] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setShown(false), SHOWN_MS);
    return () => window.clearTimeout(timer);
  }, []);

  if (!shown) return null;

  return (
    // Focused, so that OK on the remote presses it. The press itself starts the sound.
    <button type="button" autoFocus>
      <Icon name="sound" size={20} />
      {t('Turn on sound')}
    </button>
  );
}

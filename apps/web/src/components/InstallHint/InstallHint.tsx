import { useState } from 'react';
import {
  installOnAndroid,
  rememberHintClosed,
  useInstallWay,
  wasHintClosed,
} from '../../lib/install-offer';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { Modal } from '../ui/Modal';
import { t } from '../../i18n';
import { rich } from '../../i18n/rich';
import './InstallHint.css';

const bold = { strong: (words) => <strong>{words}</strong> } satisfies Parameters<typeof rich>[1];

/**
 * Offers to put Drawarium on the home screen of a phone or tablet. Shows nothing
 * on a computer, in the installed app, or where the browser cannot do it.
 */
export function InstallHint({ closable = false }: { closable?: boolean }) {
  const way = useInstallWay();
  const [closed, setClosed] = useState(() => closable && wasHintClosed());
  const [stepsOpen, setStepsOpen] = useState(false);

  if (!way || closed) return null;

  return (
    <section className="install-hint" aria-label={t('Add Drawarium to your home screen')}>
      <img src="/icons/drawarium-192.png" alt="" width={52} height={52} />
      <div className="install-hint__text">
        <strong>{t('Drawarium on your home screen')}</strong>
        <span>{t('Opens full screen, like an app.')}</span>
      </div>
      <Button
        variant="secondary"
        onClick={() => (way === 'one-tap' ? void installOnAndroid() : setStepsOpen(true))}
      >
        {t('Add')}
      </Button>
      {closable && (
        <button
          type="button"
          className="ui-icon-button install-hint__close"
          aria-label={t('Hide this')}
          onClick={() => {
            rememberHintClosed();
            setClosed(true);
          }}
        >
          <Icon name="close" size={18} />
        </button>
      )}

      <Modal
        open={stepsOpen}
        size="small"
        title={t('Add to your home screen')}
        onClose={() => setStepsOpen(false)}
        footer={<Button onClick={() => setStepsOpen(false)}>{t('Got it')}</Button>}
      >
        <ol className="install-steps">
          <li>
            <Icon name="share" />
            <span>
              {rich(
                'Tap <strong>Share</strong> in your browser. In newer versions of Safari it is behind the three dots next to the address.',
                bold,
              )}
            </span>
          </li>
          <li>
            <Icon name="addToHome" />
            <span>{rich('Scroll down and tap <strong>Add to Home Screen</strong>.', bold)}</span>
          </li>
          <li>
            <Icon name="check" />
            <span>
              {rich(
                'Tap <strong>Add</strong>. The first time you open it, you may need to sign in again.',
                bold,
              )}
            </span>
          </li>
        </ol>
      </Modal>
    </section>
  );
}

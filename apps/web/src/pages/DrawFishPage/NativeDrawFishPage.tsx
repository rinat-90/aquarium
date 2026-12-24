import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  FishDrawingCanvas,
  type FishCreation,
} from '../../components/FishDrawing/FishDrawingCanvas';
import { Icon } from '../../components/ui/Icon';
import { t } from '../../i18n';
import '../../components/ui/ui.css';
import './DrawFishPage.css';

declare global {
  interface Window {
    ReactNativeWebView?: {
      postMessage: (message: string) => void;
    };
  }
}

export function NativeDrawFishPage() {
  const [params] = useSearchParams();
  const [sending, setSending] = useState(false);

  React.useEffect(() => {
    const retry = () => setSending(false);
    window.addEventListener('draw-fish:save-failed', retry);
    return () => window.removeEventListener('draw-fish:save-failed', retry);
  }, []);

  const remainingCapacity = useMemo(() => {
    const raw = Number(params.get('remainingCapacity'));
    return Number.isFinite(raw) && raw >= 0 ? Math.min(raw, 30) : 0;
  }, [params]);

  const send = (message: object) => {
    window.ReactNativeWebView?.postMessage(JSON.stringify(message));
  };

  const handleDone = (fish: FishCreation) => {
    if (sending || fish.type !== 'drawn') return;
    setSending(true);
    send({
      type: 'draw-fish:save',
      image: fish.image,
      size: fish.size,
      headDirection: fish.headDirection ?? 'right',
    });
  };

  return (
    <main className="fish-studio">
      <header className="ui-page-bar">
        <button
          type="button"
          className="ui-icon-button"
          onClick={() => send({ type: 'draw-fish:cancel' })}
          aria-label={t('Back')}
        >
          <Icon name="back" />
        </button>
        <h1>{t('Draw a fish')}</h1>
      </header>

      <FishDrawingCanvas mode="draw" remainingCapacity={remainingCapacity} onDone={handleDone} />
      {sending && <p role="status">{t('Sending fish to your aquarium…')}</p>}
    </main>
  );
}

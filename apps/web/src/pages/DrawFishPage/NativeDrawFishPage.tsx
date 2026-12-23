import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  FishDrawingCanvas,
  type FishCreation,
} from '../../components/FishDrawing/FishDrawingCanvas';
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
    return Number.isFinite(raw) && raw >= 0
      ? Math.min(raw, 30)
      : 0;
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
    <main className="draw-fish-page">
      <header className="draw-fish-page__header">
        <button type="button" onClick={() => send({ type: 'draw-fish:cancel' })}>
          ← Back
        </button>
        <div>
          <h1>Draw Your Fish</h1>
          <p>Create a fish and bring it to life.</p>
        </div>
      </header>

      <FishDrawingCanvas
        mode="draw"
        remainingCapacity={remainingCapacity}
        onDone={handleDone}
        onCancel={() => send({ type: 'draw-fish:cancel' })}
      />
      {sending && <p role="status">Sending fish to your aquarium…</p>}
    </main>
  );
}

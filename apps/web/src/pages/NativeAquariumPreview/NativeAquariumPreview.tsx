import { useEffect, useState } from 'react';
import { ThreeAquariumView } from '../../components/Aquarium3D/ThreeAquariumView';
import {
  DEFAULT_AQUARIUM_CUSTOMIZATION,
  type AquariumCustomization,
} from '../../features/aquarium-customization/types';
import type { CreatedFish } from '../../types/fish';

type PreviewPayload = {
  fish: CreatedFish[];
  appearance: AquariumCustomization;
  feedSequence?: number;
};
export function NativeAquariumPreview() {
  const [payload, setPayload] = useState<PreviewPayload | null>(null);
  useEffect(() => {
    const receive = (event: Event) => {
      try {
        const detail = (event as CustomEvent<string>).detail;
        const value = JSON.parse(detail) as PreviewPayload;
        if (!Array.isArray(value.fish) || !value.appearance || typeof value.appearance !== 'object')
          return;
        setPayload(value);
      } catch {
        /* ignore invalid preview messages */
      }
    };
    document.addEventListener('finny-native-preview', receive);
    // Native sends only after the page has loaded; no credentials are sent to the web renderer.
    (
      window as Window & { ReactNativeWebView?: { postMessage: (message: string) => void } }
    ).ReactNativeWebView?.postMessage('ready');
    return () => document.removeEventListener('finny-native-preview', receive);
  }, []);
  return (
    <div style={{ width: '100vw', height: '100dvh', overflow: 'hidden', background: '#00162c' }}>
      <ThreeAquariumView
        createdFish={payload?.fish ?? []}
        appearance={payload?.appearance ?? DEFAULT_AQUARIUM_CUSTOMIZATION}
        embedded
        interactive={false}
        showDebugStats={false}
        feedSequence={payload?.feedSequence ?? 0}
      />
    </div>
  );
}

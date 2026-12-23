import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { AquariumCustomization } from '../aquarium-customization/types';
import { createWaterSound, type WaterSoundPlayer } from './createWaterSound';
import type { WaterEffect } from './synthesizeWater';
import { getWaterSound } from './themeAmbience';

/** Plays the water of this aquarium while `on`. */
export function useWaterSound({
  on,
  appearance,
  evening,
}: {
  on: boolean;
  appearance: AquariumCustomization;
  evening: boolean;
}) {
  const [blocked, setBlocked] = useState(false);
  const playerRef = useRef<WaterSoundPlayer | null>(null);
  const sound = useMemo(() => getWaterSound(appearance), [appearance]);

  useEffect(() => {
    playerRef.current = createWaterSound(setBlocked);
    return () => {
      playerRef.current?.destroy();
      playerRef.current = null;
    };
  }, []);

  useEffect(() => playerRef.current?.setSound(sound), [sound]);
  useEffect(() => playerRef.current?.setEvening(evening), [evening]);
  useEffect(() => playerRef.current?.setOn(on), [on]);

  const play = useCallback((effect: WaterEffect) => playerRef.current?.play(effect), []);

  return {
    play,
    /** The browser waits for somebody to touch the page or press a key. */
    blocked,
  };
}

import * as ScreenOrientation from 'expo-screen-orientation';
import { useEffect } from 'react';
import { Platform, useWindowDimensions } from 'react-native';

/** The shorter side of the smallest tablets. */
const SMALLEST_TABLET = 600;

/**
 * A phone shows pages upright and an aquarium on its side, however it is held.
 * A tablet has room for both, so it turns with the hand.
 */
export function useTurnedScreen(landscape: boolean) {
  const { width, height } = useWindowDimensions();
  const isTablet =
    Platform.OS === 'ios' ? Platform.isPad : Math.min(width, height) >= SMALLEST_TABLET;

  useEffect(() => {
    const { LANDSCAPE, PORTRAIT_UP, DEFAULT } = ScreenOrientation.OrientationLock;
    const lock = isTablet ? DEFAULT : landscape ? LANDSCAPE : PORTRAIT_UP;
    // A split screen cannot be turned. The page then fits itself to what there is.
    ScreenOrientation.lockAsync(lock).catch(() => undefined);
  }, [landscape, isTablet]);
}

import { useState } from 'react';

const SOUND_KEY = 'drawarium-sound';

function read() {
  try {
    return localStorage.getItem(SOUND_KEY) === 'on';
  } catch {
    return false;
  }
}

/** Whether this phone or computer plays the water. Off until somebody turns it on. */
export function useOwnSound() {
  const [on, setOn] = useState(read);

  const change = (next: boolean) => {
    setOn(next);
    try {
      localStorage.setItem(SOUND_KEY, next ? 'on' : 'off');
    } catch {
      // Private browsing can block storage. The choice then lasts for this visit.
    }
  };

  return [on, change] as const;
}

export const WIDTH = 1920;
export const HEIGHT = 1080;
export const FPS = 30;
/** Each shot flows into the next one for this long, in seconds. */
export const FADE = 0.4;

/** In order. The film is as long as all of them together, minus the fades. */
export const SHOTS = [
  { id: 'draw', seconds: 5.2, caption: 'Draw a fish on paper.' },
  { id: 'scan', seconds: 4.9, caption: 'Take a photo with your phone.' },
  { id: 'tv', seconds: 10.7, caption: 'It comes alive on your TV.' },
];
/** The last words appear this long before the end. */
export const END_SECONDS = 2.5;

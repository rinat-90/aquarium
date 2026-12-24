// MP4 first: iPhones and most messengers play nothing else.
const VIDEO_TYPES = [
  'video/mp4;codecs=avc1.42E01F',
  'video/mp4;codecs=avc1.4D401F',
  'video/mp4',
  'video/webm;codecs=vp9',
  'video/webm',
];

/** The kind of video this browser can record, or null when it cannot record any. */
export function videoType(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  if (!('captureStream' in HTMLCanvasElement.prototype)) return null;
  return VIDEO_TYPES.find((type) => MediaRecorder.isTypeSupported(type)) ?? null;
}

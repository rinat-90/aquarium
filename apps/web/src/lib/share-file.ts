import { inPhoneApp, shareFileInApp } from './phone-app';

/**
 * Hand a picture or video to the person. A phone opens its share sheet, where it
 * can be sent or saved to the photos. A computer downloads it.
 * Returns false when the person closed the share sheet.
 */
export async function shareOrDownload(blob: Blob, name: string): Promise<boolean> {
  if (inPhoneApp()) {
    await shareFileInApp(blob, name);
    return true;
  }

  const file = new File([blob], name, { type: blob.type });

  const isTouchScreen = window.matchMedia('(pointer: coarse)').matches;
  if (isTouchScreen && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return false;
      // Some browsers promise more than they can do. A download still works.
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // The browser reads the file after the click.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}

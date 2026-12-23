import type { FishTemplateId } from './image-processing/fishTemplateRegistry';

/** A drawing somebody left before adding it to an aquarium. */
export type DrawingDraft = {
  /** The paint only, without the lines of the coloring page. */
  paint: string;
  templateId: FishTemplateId | null;
  headDirection: 'left' | 'right';
  size: number;
  name: string;
  artist: string;
  savedAt: number;
};

const DRAFT_KEY = 'drawarium-drawing-draft';
/** Older drawings are more likely to surprise than to help. */
const KEEP_MS = 24 * 60 * 60 * 1000;

export function saveDrawingDraft(draft: Omit<DrawingDraft, 'savedAt'>, now = Date.now()) {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...draft, savedAt: now }));
  } catch {
    // Private browsing or no room: drawing works, it is only not kept.
  }
}

export function readDrawingDraft(now = Date.now()): DrawingDraft | null {
  try {
    const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null') as DrawingDraft | null;
    const usable =
      typeof draft?.paint === 'string' &&
      draft.paint.startsWith('data:image/') &&
      Number.isFinite(draft.size) &&
      now - draft.savedAt < KEEP_MS;
    return usable ? draft : null;
  } catch {
    return null;
  }
}

export function forgetDrawingDraft() {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Nothing was kept, so there is nothing to forget.
  }
}

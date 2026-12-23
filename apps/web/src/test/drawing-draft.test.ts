import { afterEach, describe, expect, it } from 'vitest';

import { forgetDrawingDraft, readDrawingDraft, saveDrawingDraft } from '../lib/drawing-draft';

const draft = {
  paint: 'data:image/png;base64,AAAA',
  templateId: null,
  headDirection: 'right' as const,
  size: 1,
  name: 'Bubbles',
  artist: '',
};
const HOUR = 60 * 60 * 1000;

afterEach(() => localStorage.clear());

describe('drawing draft', () => {
  it('comes back after leaving the page', () => {
    saveDrawingDraft(draft, 1000);
    expect(readDrawingDraft(1000 + HOUR)).toMatchObject(draft);
  });

  it('is gone after a day and once the fish is added', () => {
    saveDrawingDraft(draft, 1000);
    expect(readDrawingDraft(1000 + 25 * HOUR)).toBeNull();
    forgetDrawingDraft();
    expect(readDrawingDraft(1000)).toBeNull();
  });

  it('ignores something it cannot draw', () => {
    localStorage.setItem('drawarium-drawing-draft', '{"paint":5}');
    expect(readDrawingDraft()).toBeNull();
    localStorage.setItem('drawarium-drawing-draft', 'not json');
    expect(readDrawingDraft()).toBeNull();
  });
});

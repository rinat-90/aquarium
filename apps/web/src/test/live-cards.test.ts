import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createGraphicsQualityController,
  DEFAULT_GRAPHICS_LEVEL,
  PREVIEW_FPS,
  PREVIEW_SPEED,
  writeGraphicsLevel,
} from '../components/Aquarium3D/createGraphicsQualityController';
import { lastUsedFirst } from '../lib/last-used-first';
import {
  canShowLiveCards,
  canShowLiveTank,
  giveUpLiveCards,
} from '../pages/AquariumsPage/liveSupport';
import { pickLiveCard } from '../pages/AquariumsPage/pickLiveCard';

describe('lastUsedFirst', () => {
  const tank = (id: string, lastUsedAt: string | null, isDefault = false) => ({
    id,
    lastUsedAt,
    isDefault,
  });
  const ids = (tanks: { id: string }[]) => tanks.map(({ id }) => id).join('');

  it('moves only the aquarium that was used last', () => {
    const tanks = [
      tank('a', '2026-12-20T10:00:00Z', true),
      tank('b', null),
      tank('c', '2026-12-23T10:00:00Z'),
      tank('d', '2026-12-22T10:00:00Z'),
    ];
    expect(ids(lastUsedFirst(tanks))).toBe('cabd');
  });

  it('starts with the default aquarium before any was used', () => {
    expect(ids(lastUsedFirst([tank('a', null), tank('b', null, true)]))).toBe('ba');
    expect(lastUsedFirst([])).toEqual([]);
  });
});

describe('pickLiveCard', () => {
  const cards = [
    { id: 'first', top: 100, bottom: 400 },
    { id: 'second', top: 450, bottom: 650 },
    { id: 'third', top: 700, bottom: 900 },
  ];

  it('prefers the pointed card while it is on screen', () => {
    expect(pickLiveCard(cards, 800, 'first')).toBe('first');
    expect(pickLiveCard(cards, 780, 'third')).toBe('first');
  });

  it('takes the card in the middle of the screen', () => {
    expect(pickLiveCard(cards, 1000, null)).toBe('second');
  });

  it('takes none when no card is half visible', () => {
    expect(pickLiveCard([{ id: 'a', top: -150, bottom: 50 }], 800, 'a')).toBeNull();
    expect(pickLiveCard([], 800, null)).toBeNull();
  });
});

describe('preview quality', () => {
  it('is happy with its own frame rate and never gets sharper', () => {
    const controller = createGraphicsQualityController(DEFAULT_GRAPHICS_LEVEL, PREVIEW_SPEED);
    for (let i = 0; i < PREVIEW_FPS * 60; i += 1) controller.update(1 / PREVIEW_FPS);
    expect(controller.getLevel()).toBe(DEFAULT_GRAPHICS_LEVEL);
  });
});

describe('canShowLiveCards', () => {
  const reduceMotion = (matches: boolean) =>
    vi.stubGlobal('matchMedia', () => ({ matches }) as MediaQueryList);

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('lets the welcome tank move on a TV that once needed the lowest quality', () => {
    reduceMotion(false);
    writeGraphicsLevel(4);
    expect(canShowLiveTank()).toBe(false);
    const browser = vi.spyOn(navigator, 'userAgent', 'get');
    browser.mockReturnValue('Mozilla/5.0 (Linux; NetCast; U) Chrome/132.0.0.0 SmartTV/10.0');
    expect(canShowLiveTank()).toBe(true);
    reduceMotion(true);
    expect(canShowLiveTank()).toBe(false);
    browser.mockRestore();
  });

  it('respects reduced motion, slow screens and an earlier failure', () => {
    reduceMotion(true);
    expect(canShowLiveCards()).toBe(false);
    reduceMotion(false);
    expect(canShowLiveCards()).toBe(true);
    writeGraphicsLevel(4);
    expect(canShowLiveCards()).toBe(false);
    localStorage.clear();
    giveUpLiveCards();
    expect(canShowLiveCards()).toBe(false);
  });
});

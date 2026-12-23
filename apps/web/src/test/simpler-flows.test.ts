import { describe, expect, it } from 'vitest';

import { chooseAquarium } from '../lib/choose-aquarium';
import { fishName } from '../lib/fish-name';
import { loginPath, safeRedirect, verifyEmailPath } from '../lib/safe-redirect';

describe('safeRedirect', () => {
  it.each(['/tv/manage', '/tv/pair/abc', '/fish/create?aquariumId=1'])('keeps %s', (path) => {
    expect(safeRedirect(path)).toBe(path);
  });

  it.each([
    null,
    '',
    'https://evil.example',
    '//evil.example',
    '/\\evil.example',
    '/\t/evil.example',
    'javascript:alert(1)',
    '/login?redirect=/login',
    '/signup',
  ])('sends %j to the dashboard', (path) => {
    expect(safeRedirect(path)).toBe('/aquariums');
  });
});

describe('loginPath', () => {
  it('remembers the page someone asked for', () => {
    expect(loginPath('/fish/create?aquariumId=1')).toBe(
      '/login?redirect=%2Ffish%2Fcreate%3FaquariumId%3D1',
    );
  });

  it('stays short for the dashboard', () => {
    expect(loginPath('/aquariums')).toBe('/login');
  });
});

describe('verifyEmailPath', () => {
  it('remembers the TV code while the email is on its way', () => {
    const path = verifyEmailPath('a+b@example.com', '/tv/pair/abc');
    const params = new URL(path, 'https://site.example').searchParams;
    expect(params.get('email')).toBe('a+b@example.com');
    expect(params.get('redirect')).toBe('/tv/pair/abc');
  });
});

describe('chooseAquarium', () => {
  const aquariums = [
    { id: 'a', isDefault: false, lastUsedAt: null },
    { id: 'b', isDefault: true, lastUsedAt: null },
  ];

  it('uses the requested aquarium', () => {
    expect(chooseAquarium(aquariums, 'a')).toBe('a');
  });

  it('falls back to the one used last', () => {
    const used = { id: 'c', isDefault: false, lastUsedAt: '2026-12-23T10:00:00Z' };
    expect(chooseAquarium([...aquariums, used], null)).toBe('c');
  });

  it('then to the default, then the first, then nothing', () => {
    expect(chooseAquarium(aquariums, 'gone')).toBe('b');
    expect(chooseAquarium([aquariums[0]], null)).toBe('a');
    expect(chooseAquarium([], null)).toBe('');
  });
});

describe('fishName', () => {
  it('uses the typed name without spaces around it', () => {
    expect(fishName('  Bubbles ', 2)).toBe('Bubbles');
  });

  it.each([undefined, '', '   '])('numbers the fish when the name is %j', (typed) => {
    expect(fishName(typed, 2)).toBe('Fish 3');
  });
});

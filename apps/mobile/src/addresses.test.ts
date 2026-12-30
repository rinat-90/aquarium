import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isOurs, needsBackButton, readSignIn, safeFileName, whereToOpen } from './addresses';
import { TABS, WIDEST_WITH_TABS } from './tabs';

const SITE = 'https://drawarium.app';
const web = (path: string) =>
  readFileSync(new URL(`../../web/src/${path}`, import.meta.url), 'utf8');

describe('addresses', () => {
  it('knows our site from one that only looks like it', () => {
    expect(isOurs('https://drawarium.app', SITE)).toBe(true);
    expect(isOurs('https://drawarium.app/album', SITE)).toBe(true);
    expect(isOurs('https://drawarium.app.example.com/', SITE)).toBe(false);
    expect(isOurs('https://drawarium.app@example.com/', SITE)).toBe(false);
    expect(isOurs('http://drawarium.app/', SITE)).toBe(false);
  });

  it('opens other sites in the browser, and unknown addresses nowhere', () => {
    expect(whereToOpen('https://drawarium.app/f/abc', SITE)).toBe('here');
    expect(whereToOpen('about:blank', SITE)).toBe('here');
    expect(whereToOpen('https://accounts.google.com/', SITE)).toBe('outside');
    expect(whereToOpen('mailto:hello@example.com', SITE)).toBe('outside');
    expect(whereToOpen('javascript:alert(1)', SITE)).toBe('nowhere');
    expect(whereToOpen('intent://scan/#Intent;end', SITE)).toBe('nowhere');
  });

  it('reads what the browser came back with', () => {
    expect(readSignIn('drawarium://signed-in?code=abc')).toEqual({ code: 'abc' });
    expect(readSignIn('drawarium://signed-in?code=abc#')).toEqual({ code: 'abc' });
    expect(readSignIn('drawarium://signed-in?error=expired')).toEqual({ error: 'expired' });
    expect(readSignIn('drawarium://signed-in')).toEqual({ error: 'failed' });
  });

  it('adds a Back button only where the page has none', () => {
    expect(needsBackButton('/coloring-pages')).toBe(true);
    expect(needsBackButton('/coloring-pages/clownfish')).toBe(true);
    // This one has its own.
    expect(needsBackButton('/coloring-pages/clownfish/scan')).toBe(false);
    expect(needsBackButton('/terms')).toBe(true);
    expect(needsBackButton('/')).toBe(false);
    expect(needsBackButton('/aquariums/1')).toBe(false);
  });

  it('keeps a file name inside its folder', () => {
    expect(safeFileName('../../a b.pdf')).toBe('a-b.pdf');
    expect(safeFileName('..')).toBe('drawarium');
  });
});

describe('what must stay the same as on the site', () => {
  it('has the same tabs and the same width', () => {
    const layout = web('layout/AppLayout.tsx');
    for (const { path, icon, label } of TABS) {
      expect(layout).toContain(`{ to: '${path}', icon: '${icon}', label: '${label}' }`);
    }
    expect(web('layout/AppLayout.css')).toContain(`@media (max-width: ${WIDEST_WITH_TABS}px)`);
  });

  it('knows every request that the site can send', () => {
    const kinds = (text: string) =>
      [
        ...text
          .split('type Request =')[1]!
          .split(';\n\n')[0]!
          .matchAll(/type: '([\w-]+)'/g),
      ]
        .map((match) => match[1])
        .sort();
    const bridge = readFileSync(new URL('./bridge.ts', import.meta.url), 'utf8');
    expect(kinds(web('lib/phone-app.ts'))).toEqual(kinds(bridge));
  });
});

import { describe, expect, it } from 'vitest';
import { fromDrawarium } from '../lib/mailer.js';
import { verificationReturnUrl } from '../lib/verification-return-url.js';

const web = 'https://site.example/';

describe('verificationReturnUrl', () => {
  it.each([
    ['https://site.example/tv/pair/abc', 'https://site.example/tv/pair/abc'],
    ['/fish/create?aquariumId=1', 'https://site.example/fish/create?aquariumId=1'],
    // Never another website, whatever was asked for.
    ['https://evil.example/tv/pair/abc', 'https://site.example/tv/pair/abc'],
    ['https://evil.example//evil.example/x', 'https://site.example//evil.example/x'],
    ['javascript:alert(1)', 'https://site.example/alert(1)'],
    ['/', 'https://site.example/aquariums'],
    [null, 'https://site.example/aquariums'],
  ])('%j leads to %s', (requested, expected) => {
    expect(verificationReturnUrl(requested, web)).toBe(expected);
  });
});

describe('fromDrawarium', () => {
  it.each(['Family Aquarium <hello@site.example>', 'hello@site.example'])(
    'shows the product name for %s',
    (sender) => {
      expect(fromDrawarium(sender)).toBe('Drawarium <hello@site.example>');
    },
  );
});

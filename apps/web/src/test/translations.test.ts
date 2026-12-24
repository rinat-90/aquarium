import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { CHARACTER_INFO } from '@aquarium/aquarium-engine/character';
import { GROWTH_STAGES } from '@aquarium/aquarium-engine/growth';
import { BASE_ERROR_CODES } from 'better-auth';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { FISH_SPECIES_LIST } from '../config/fishSpecies';
import {
  DECORATION_CATALOG,
  DECORATION_CATEGORIES,
} from '../features/aquarium-customization/decorationRegistry';
import { AQUARIUM_THEMES } from '../features/aquarium-customization/themeRegistry';
import { ru } from '../i18n/ru';
import { FISH_TEMPLATES } from '../lib/image-processing/fishTemplateRegistry';

const root = join(import.meta.dirname, '..');
const sources = (folder: string) =>
  readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((path) => /\.tsx?$/.test(path) && !/\b(test|integration|i18n)\//.test(path))
    .map((path) => join(folder, path));

type Found = { key: string; place: string };
const words: Found[] = [];
const plurals: Found[] = [];
const tooEarly: string[] = [];

function isInFunction(node: ts.Node): boolean {
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (ts.isFunctionLike(parent)) return true;
  }
  return false;
}

/** Both sides of `t(big ? 'Large' : 'Small')` and `t(label ?? 'Body')`. */
function literals(node: ts.Expression | undefined): string[] {
  if (!node) return [];
  if (ts.isStringLiteralLike(node)) return [node.text];
  if (ts.isConditionalExpression(node)) {
    return [...literals(node.whenTrue), ...literals(node.whenFalse)];
  }
  if (ts.isBinaryExpression(node)) return [...literals(node.left), ...literals(node.right)];
  return [];
}

for (const path of sources(root)) {
  const file = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true);
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const name = node.expression.text;
      const place = `${relative(root, path)}:${file.getLineAndCharacterOfPosition(node.pos).line + 1}`;
      if (['t', 'msg', 'rich'].includes(name)) {
        for (const key of literals(node.arguments[0])) words.push({ key, place });
      }
      if (name === 'plural') {
        for (const key of literals(node.arguments[2])) plurals.push({ key, place });
      }
      if (['t', 'plural', 'rich', 'errorText'].includes(name) && !isInFunction(node)) {
        tooEarly.push(place);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
}

const named = (place: string, ...keys: (string | undefined)[]) =>
  keys.filter((key) => key !== undefined).map((key) => ({ key, place }));

words.push(
  ...AQUARIUM_THEMES.flatMap(({ name }) => named('themes', name)),
  ...DECORATION_CATALOG.flatMap(({ name }) => named('decorations', name)),
  ...DECORATION_CATEGORIES.flatMap(({ label }) => named('decoration categories', label)),
  ...FISH_SPECIES_LIST.flatMap((fish) =>
    named('3D fish', fish.name, fish.bodyLabel, fish.finLabel),
  ),
  ...FISH_TEMPLATES.flatMap(({ name, about }) => named('coloring pages', name, about)),
  ...GROWTH_STAGES.flatMap(({ name }) => named('growth', name)),
  ...Object.values(CHARACTER_INFO).flatMap(({ name, about }) => named('character', name, about)),
);

const translations: Record<string, string | readonly string[]> = ru;
const missing = (found: Found[], isRight: (key: string) => boolean) => [
  ...new Set(found.filter(({ key }) => !isRight(key)).map(({ key, place }) => `${place} ${key}`)),
];
const marks = (text: string) => [...new Set(text.match(/\{\w+\}|<\/?\w+>/g) ?? [])].sort();

describe('Russian', () => {
  it('has all the words', () => {
    expect(missing(words, (key) => typeof translations[key] === 'string')).toEqual([]);
  });

  it('has three forms for everything that is counted', () => {
    expect(missing(plurals, (key) => Array.isArray(translations[key]))).toEqual([]);
  });

  it('keeps the values and links of a sentence', () => {
    for (const [english, russian] of Object.entries(translations)) {
      const allowed = marks(english);
      for (const text of typeof russian === 'string' ? [russian] : russian) {
        // {name} and {animal} are the same animal, and Russian needs the form that fits.
        const used = marks(text).map((mark) => (mark === '{name}' && allowed.includes('{animal}') ? '{animal}' : mark));
        expect({ english, marks: used.filter((mark) => !allowed.includes(mark)) }).toEqual({
          english,
          marks: [],
        });
        const tags = allowed.filter((mark) => mark.startsWith('<'));
        expect({ english, tags: used.filter((mark) => mark.startsWith('<')) }).toEqual({
          english,
          tags,
        });
      }
    }
  });

  it('has nothing that is no longer used', () => {
    const known = new Set([...words, ...plurals].map(({ key }) => key));
    const server = sources(join(root, '../../api/src'))
      .map((path) => readFileSync(path, 'utf8').replace(/\$\{\w+\}/g, '{count}'))
      .join('\n');
    const signIn = new Set(Object.values(BASE_ERROR_CODES).map(({ message }) => message));
    const unused = Object.keys(translations).filter(
      (key) => !known.has(key) && !server.includes(key) && !signIn.has(key as never),
    );
    expect(unused).toEqual([]);
  });
});

it('translates words when they are shown, not before the list has arrived', () => {
  expect(tooEarly).toEqual([]);
});

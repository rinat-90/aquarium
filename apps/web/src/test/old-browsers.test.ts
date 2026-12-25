import { expect, it } from 'vitest';
import { addMissingFunctions } from '../old-browsers';

const MISSING = [
  [Object, 'hasOwn'],
  [Array.prototype, 'at'],
  [String.prototype, 'replaceAll'],
] as const;

it('adds the functions that TVs from 2021 do not have', () => {
  const originals = MISSING.map(([target, name]) => Object.getOwnPropertyDescriptor(target, name)!);
  let results: unknown[];
  // Without a pause in between, since the test runner needs these functions too.
  try {
    for (const [target, name] of MISSING) Reflect.deleteProperty(target, name);
    addMissingFunctions();
    results = [
      Object.hasOwn({ shark: 1 }, 'shark'),
      Object.hasOwn({}, 'toString'),
      [1, 2, 3].at(-1),
      [1, 2, 3].at(0),
      [1].at(5),
      'a+b+c'.replaceAll('+', '-'),
    ];
  } finally {
    MISSING.forEach(([target, name], index) =>
      Object.defineProperty(target, name, originals[index]),
    );
  }
  expect(results).toEqual([true, false, 3, 1, undefined, 'a-b-c']);
});

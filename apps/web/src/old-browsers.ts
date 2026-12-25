/**
 * Functions that the browsers of TVs from 2021 and 2022 do not have yet. The
 * build rewrites new syntax for them (see vite.config.ts), but not functions.
 */

type OldObject = { hasOwn?: typeof Object.hasOwn };
type OldArray = { at?: (this: unknown[], index: number) => unknown };
type OldString = { replaceAll?: (this: string, from: string, to: string) => string };

const define = (target: object, name: string, value: unknown) =>
  Object.defineProperty(target, name, { value, writable: true, configurable: true });

export function addMissingFunctions() {
  // Chrome 93
  if (!(Object as OldObject).hasOwn) {
    define(Object, 'hasOwn', (object: object, key: PropertyKey) =>
      Object.prototype.hasOwnProperty.call(object, key),
    );
  }

  // Chrome 92
  if (!(Array.prototype as OldArray).at) {
    define(Array.prototype, 'at', function (this: unknown[], index: number) {
      const whole = Math.trunc(index) || 0;
      return this[whole < 0 ? this.length + whole : whole];
    });
  }

  // Chrome 85. Only for a text to look for, not for a pattern.
  if (!(String.prototype as OldString).replaceAll) {
    define(String.prototype, 'replaceAll', function (this: string, from: string, to: string) {
      return this.split(from).join(to);
    });
  }
}

addMissingFunctions();

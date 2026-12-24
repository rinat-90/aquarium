import { Fragment, type ReactNode } from 'react';
import { fill, t } from './index';

type Tags = Record<string, (words: string) => ReactNode>;

/**
 * Translates a sentence with links or bold words in it. Every language puts them where
 * it needs them: `rich('Read the <terms>Terms</terms>', { terms: (words) => <a>{words}</a> })`.
 */
export function rich(text: string, tags: Tags, values?: Record<string, string | number>) {
  // Values go in last, so that a name with < in it stays a name.
  const parts = t(text).split(/<(\w+)>(.*?)<\/\1>/);
  return parts.map((part, index) => {
    if (index % 3 === 1) return null;
    const words = fill(part, values);
    return (
      <Fragment key={index}>{index % 3 === 2 ? tags[parts[index - 1]!]!(words) : words}</Fragment>
    );
  });
}

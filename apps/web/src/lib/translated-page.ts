/**
 * Chrome's "Translate this page" and some extensions replace the text on the page
 * with their own elements. React still holds the old text, and removing it, or adding
 * something in front of it, throws an error that closes the whole page.
 * See https://github.com/facebook/react/issues/11538
 *
 * Here such a step is skipped or done as well as possible, so the page stays open.
 */
export function keepTranslatedPageOpen() {
  const { removeChild, insertBefore } = Node.prototype;

  Node.prototype.removeChild = function <T extends Node>(this: Node, child: T): T {
    if (child instanceof Node && child.parentNode !== this) {
      console.warn('Something else already took this off the page', child);
      return child;
    }
    return removeChild.call(this, child) as T;
  };

  Node.prototype.insertBefore = function <T extends Node>(
    this: Node,
    added: T,
    next: Node | null,
  ): T {
    if (next instanceof Node && next.parentNode !== this) {
      console.warn('Something else already took this off the page', next);
      return insertBefore.call(this, added, null) as T;
    }
    return insertBefore.call(this, added, next) as T;
  };
}

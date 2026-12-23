/**
 * Error texts can carry what people typed, their email or a sign-in token.
 * Everything here runs before a report is logged or emailed.
 */
export function scrubText(text: string): string {
  return (
    text
      .replace(/data:[^\s)'"]+/g, '[data]')
      // Text in double quotes is often a value, such as a fish name in a JSON error.
      .replace(/"[^"\n]*"/g, '"…"')
      .replace(/[^\s@<>()'"`:/]+@[^\s@<>()'"`:/]+\.[^\s@<>()'"`:/]+/g, '[email]')
      // Keep a link's address, drop what follows it.
      .replace(/(https?:\/\/[^\s?#)]+)[?#][^\s:)]*/g, '$1')
      .replace(/\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/gi, '[id]')
      // Ids and tokens: long runs that mix letters and digits.
      .replace(/\b(?=[A-Za-z_]*\d)[A-Za-z0-9_]{24,}\b/g, '[id]')
      .replace(/\b(?=[A-Za-z_-]*\d)[A-Za-z0-9_-]{40,}/g, '[id]')
  );
}

/** Error messages, including Prisma's, which quote the saved values above the last line. */
export function scrubMessage(name: string, message: string): string {
  const lines = message.split('\n').filter((line) => line.trim());
  const text = name.startsWith('PrismaClient') ? lines.at(-1) : lines[0];
  return scrubText((text ?? '').trim()).slice(0, 300);
}

/** Only the lines that name code. The first lines of a stack repeat the message. */
export function scrubStack(stack: string): string[] {
  return (
    stack
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => !line.includes('(node:'))
      .filter((line) => /^at\s/.test(line) || /^[^\s@]*@\S+:\d+/.test(line))
      .slice(0, 8)
      // Package folders are long and look like emails, such as `@prisma+client@7.10.1`.
      .map((line) => scrubText(line.replace(/[^\s(]*\/node_modules\//g, '')).slice(0, 250))
  );
}

/** `/aquariums/cmabc123…?x=1` becomes `/aquariums/:id`. */
export function scrubPath(path: string): string {
  return path
    .split(/[?#]/)[0]!
    .replace(/^(\/tv\/pair|\/api\/tv\/pairing|\/api\/auth\/reset-password)\/[^/]+/, '$1/:code')
    .split('/')
    .map((part) => (part.length >= 16 || (part.length >= 8 && /\d/.test(part)) ? ':id' : part))
    .join('/')
    .slice(0, 120);
}

/** The kind of browser and device, without the exact build that could single someone out. */
export function describeBrowser(userAgent: string | undefined): string {
  const ua = userAgent ?? '';
  const find = (pattern: RegExp) => pattern.exec(ua)?.[1];
  const chrome = find(/Chrome\/(\d+)/);
  const browser = find(/Edg\/(\d+)/)
    ? `Edge ${find(/Edg\/(\d+)/)}`
    : find(/(?:Firefox|FxiOS)\/(\d+)/)
      ? `Firefox ${find(/(?:Firefox|FxiOS)\/(\d+)/)}`
      : find(/CriOS\/(\d+)/)
        ? `Chrome ${find(/CriOS\/(\d+)/)}`
        : chrome
          ? `Chrome ${chrome}`
          : find(/Version\/(\d+)[^ ]* .*Safari/)
            ? `Safari ${find(/Version\/(\d+)/)}`
            : 'unknown browser';
  const device = /Web0S|webOS/i.test(ua)
    ? 'LG TV'
    : /Tizen|SMART-TV/i.test(ua)
      ? 'Samsung TV'
      : /Android TV|GoogleTV|BRAVIA|AFT[A-Z]/i.test(ua)
        ? 'Android TV'
        : /iPhone/.test(ua)
          ? 'iPhone'
          : /iPad/.test(ua)
            ? 'iPad'
            : /Android/.test(ua)
              ? 'Android'
              : /Macintosh/.test(ua)
                ? 'Mac'
                : /Windows/.test(ua)
                  ? 'Windows'
                  : /Linux/.test(ua)
                    ? 'Linux'
                    : 'unknown device';
  return `${browser}, ${device}`;
}

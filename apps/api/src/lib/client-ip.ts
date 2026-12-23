import { timingSafeEqual } from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';
import { isIP } from 'node:net';

const single = (value: string | string[] | undefined) =>
  typeof value === 'string' ? value.trim() : undefined;

function sentByOurWebServer(headers: IncomingHttpHeaders) {
  const expected = process.env.PROXY_SECRET;
  const received = single(headers['x-proxy-secret']);
  if (!expected || !received) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** One household usually holds a whole IPv6 /64, so count it as one address. */
function normalize(ip: string) {
  const address = ip.toLowerCase().replace(/^::ffff:(?=\d+\.)/, '');
  if (isIP(address) !== 6) return address;
  const [left = '', right] = address.split('::');
  const head = left ? left.split(':') : [];
  const tail = right ? right.split(':') : [];
  const groups =
    right === undefined
      ? head
      : [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail];
  const network = groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, ''));
  return `${network.join(':')}::`;
}

/**
 * The address of the person's device, for rate limits.
 *
 * Browsers reach the API through the web server, so Railway's X-Real-IP names
 * the web server for every one of them. The web server therefore passes the real
 * address in X-Client-IP, which counts only together with the shared
 * PROXY_SECRET. Without it anyone could invent a new address for each request.
 */
export function clientIp(headers: IncomingHttpHeaders, remoteAddress: string | undefined): string {
  const candidates = [
    sentByOurWebServer(headers) ? single(headers['x-client-ip']) : undefined,
    single(headers['x-real-ip']), // Railway's edge overwrites this one.
    remoteAddress,
  ];
  const ip = candidates.find((value) => value !== undefined && isIP(value) !== 0);
  return ip ? normalize(ip) : 'unknown';
}

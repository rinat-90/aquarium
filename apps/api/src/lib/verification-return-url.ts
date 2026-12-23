/**
 * Where the link in a verification email leads. It keeps the page the person
 * asked for, such as connecting a TV, but always on our own website.
 */
export function verificationReturnUrl(requested: string | null, webUrl: string): string {
  const web = new URL(webUrl);
  const home = new URL('/aquariums', web).toString();
  if (!requested || !URL.canParse(requested, web)) return home;

  const { pathname, search } = new URL(requested, web);
  if (pathname === '/') return home;

  const target = new URL(web.origin);
  target.pathname = pathname;
  target.search = search;
  return target.toString();
}

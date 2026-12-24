/**
 * The API answers on the same address as the site: the web server passes requests on.
 * A sign-in cookie set by any other address would not reach this one.
 */
export const API_URL = window.location.origin;

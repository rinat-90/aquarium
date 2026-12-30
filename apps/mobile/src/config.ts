/** The site that the app shows. A test build can use another one, such as a computer at home. */
export const SITE = (process.env.EXPO_PUBLIC_SITE_URL || 'https://drawarium.app').replace(
  /\/$/,
  '',
);

/** Added to the browser's name, so the site knows it is in the app. Raise it when the bridge changes. */
export const APP_NAME = 'DrawariumApp/1';

/** The colors of apps/web/src/styles/tokens.css. */
export const COLORS = {
  wall: '#0c222c',
  wallDeep: '#081921',
  text: '#f3f8f9',
  muted: '#a3bcc6',
  accent: '#ff9b3f',
  onAccent: '#2a1300',
};

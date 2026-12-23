interface ImportMetaEnv {
  readonly VITE_APP_VERSION?: string;
}

interface Window {
  /** Set once the app runs. The small script in index.html stops reporting then. */
  appStarted?: boolean;
}

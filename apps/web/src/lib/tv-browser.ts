/** LG, Samsung, Sony, Fire TV, Chromecast, and most others that call themselves a smart TV. */
const TV =
  /web0s|webos|netcast|smart-?tv|tizen|hbbtv|bravia|crkey|google ?tv|android ?tv|\baft\w+/i;

/** A large screen with a weak processor, whatever page it shows. */
export const isTvBrowser = (userAgent = navigator.userAgent) => TV.test(userAgent);

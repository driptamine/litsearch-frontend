export const BASE_API_URL = "//api.themoviedb.org/3";
// export const BASE_API_URL = "//api.themoviedb.org/3";
// export const TRACK_API_URL = "//localhost:8000";


const isDev = import.meta.env.MODE === 'development';
const defaultApiUrl = isDev ? 'http://localhost:8000' : 'https://litloop.duckdns.org';
const defaultWsUrl = isDev ? 'ws://localhost:8000' : 'wss://litloop.duckdns.org';
const defaultFrontendUrl = isDev ? 'http://localhost:3001' : 'https://litloop.netlify.app';

const deriveWsUrl = (apiUrl) => {
  if (!apiUrl) return null;
  if (apiUrl.startsWith('https://')) return `wss://${apiUrl.slice('https://'.length)}`;
  if (apiUrl.startsWith('http://')) return `ws://${apiUrl.slice('http://'.length)}`;
  return null;
};

export const TRACK_API_URL = import.meta.env.VITE_API_URL || defaultApiUrl;
export const LITLOOP_API_URL = import.meta.env.VITE_API_URL || defaultApiUrl;
export const HN_ITEM_URL_PREFIX = 'https://news.ycombinator.com/item?id=';
export const BOOKMARKS_PATH = '/boomarks';
export const WS_URL = import.meta.env.VITE_WS_URL || deriveWsUrl(import.meta.env.VITE_API_URL) || defaultWsUrl;
// The site is served from several origins (litloop.org, litloop.netlify.app,
// layero embeds, localhost): OAuth must bounce back to the origin the user
// actually opened, not to the domain baked in at build time.
const pageOrigin = globalThis.location?.origin;
const runtimeOrigin = pageOrigin && pageOrigin.startsWith('http') ? pageOrigin : null;
export const FRONTEND_CALLBACK_URL = runtimeOrigin || import.meta.env.VITE_FRONTEND_URL || defaultFrontendUrl;
export const GOOGLE_CALLBACK_URL = new URL('/auth/google/callback', FRONTEND_CALLBACK_URL).href;
// export const FRONTEND_CALLBACK_URL = import.meta.env.MODE === 'production' ? 'http://localhost:3001' : 'https://litloop.netlify.app'
// export const TRACK_API_URL = import.meta.env.MODE === 'development' ? 'http://localhost:8000' : 'https://api.litloop.co'
// export const TRACK_API_URL = import.meta.env.MODE === 'development' ? 'localhost:8000' : 'api.litloop.co'
export const BING_API_URL = "//api.bing.microsoft.com";
export const TRACK_API_URL_SPOTIFY = "//i.scdn.co/";

import axios from 'axios';

const apiUrl = 'https://hacker-news.firebaseio.com/v0';

export const feeds = {
  top: 'Top',
  new: 'New',
  best: 'Best',
  ask: 'Ask HN',
  show: 'Show HN',
} as const;

export type HNFeed = keyof typeof feeds;

export type HNItem = {
  id: number;
  type: 'story' | 'comment' | 'job' | 'poll' | 'pollopt';
  title?: string;
  by?: string;
  time?: number;
  text?: string;
  url?: string;
  score?: number;
  descendants?: number;
  parent?: number;
  kids?: number[];
  deleted?: boolean;
  dead?: boolean;
};

async function getJSON<T>(path: string, signal: AbortSignal) {
  const { data } = await axios.get<T>(apiUrl + path, { signal, timeout: 12000 });
  return data;
}

export const getStoryIds = (feed: HNFeed, signal: AbortSignal) =>
  getJSON<number[]>(`/${feed}stories.json`, signal);

export const getItem = (id: number, signal: AbortSignal) =>
  getJSON<HNItem | null>(`/item/${id}.json`, signal);

const hnItemURLPrefix = 'https://news.ycombinator.com/item?id=';

export const hnItemURL = (id: number) => `${hnItemURLPrefix}${id}`;

export function parseHNItemId(value?: string) {
  if (!value || !/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

export function hnItemIdFromURL(url: string) {
  return url.startsWith(hnItemURLPrefix) ? parseHNItemId(url.slice(hnItemURLPrefix.length)) : null;
}

export function storyURL(value?: string) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

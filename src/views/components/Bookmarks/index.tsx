import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { styled } from '@linaria/react';
import { Link } from 'react-router-dom';
import { LuBookmark, LuBookmarkCheck } from 'react-icons/lu';
import axios from 'axios';
import { authHeader } from 'core/api/rest-helper';
import { BOOKMARKS_PATH, HN_ITEM_URL_PREFIX, LITLOOP_API_URL } from 'core/constants/urls';
import useSelectAuthUser from 'core/hooks/useSelectAuthUser';

export const hnBookmarksPath = '/hn?feed=bookmarks';

const sources = {
  hn: { tag: 'hacker-news', prefix: '/hn/', url: HN_ITEM_URL_PREFIX, label: 'Hacker News' },
  post: { tag: 'litloop-post', prefix: '/posts/', url: 'https://litloop.org/posts/', label: 'LitLoop post' },
} as const;

type BookmarkKind = keyof typeof sources;
type BookmarkPath = `/hn/${number}` | `/posts/${string}`;
type Bookmark = { path: BookmarkPath; kind: BookmarkKind; title: string; createdAt: number };
type SavedLink = { url: string; title: string; hashtags: string[]; created_at: string };

type BookmarkState = {
  signedIn: boolean;
  saved: Map<BookmarkPath, Bookmark> | null;
  failed: boolean;
  saveStatus: Partial<Record<BookmarkPath, 'saving' | 'error'>>;
  save: (path: BookmarkPath, title: string) => Promise<void>;
};

const BookmarkContext = createContext<BookmarkState | null>(null);

async function getBookmarks(kind: BookmarkKind, signal: AbortSignal) {
  const source = sources[kind];
  const items: Bookmark[] = [];
  let totalPages = 1;
  for (let page = 1; page <= totalPages; page += 1) {
    const { data } = await axios.get<{ results: SavedLink[]; total_pages: number }>(
      `${LITLOOP_API_URL}/links/search/`, {
        headers: authHeader(),
        params: { q: source.tag, page, page_size: 100 },
        signal,
        timeout: 12000,
      },
    );
    totalPages = data.total_pages;
    for (const link of data.results) {
      if (!link.hashtags.includes(source.tag) || !link.url.startsWith(source.url)) continue;
      const id = link.url.slice(source.url.length);
      if (!/^[1-9]\d*$/.test(id)) continue;
      items.push({ path: `${source.prefix}${id}` as BookmarkPath, kind, title: link.title, createdAt: Date.parse(link.created_at) || 0 });
    }
  }
  return items;
}

function BookmarkSession({ kind, signedIn, children }: { kind?: BookmarkKind; signedIn: boolean; children: ReactNode }) {
  const [saved, setSaved] = useState<Map<BookmarkPath, Bookmark> | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [saveStatus, setSaveStatus] = useState<BookmarkState['saveStatus']>({});
  const saving = useRef(new Set<BookmarkPath>());

  useEffect(() => {
    if (!signedIn) return;
    const request = new AbortController();
    const kinds: BookmarkKind[] = kind ? [kind] : ['hn', 'post'];
    Promise.all(kinds.map(value => getBookmarks(value, request.signal))).then(groups => {
      if (request.signal.aborted) return;
      const items = groups.flat().sort((a, b) => b.createdAt - a.createdAt);
      const unique = new Map<BookmarkPath, Bookmark>();
      for (const item of items) {
        if (!unique.has(item.path)) unique.set(item.path, item);
      }
      setSaved(unique);
    }).catch(() => {
      if (!request.signal.aborted) setFailed(true);
    });
    return () => request.abort();
  }, [signedIn, kind, attempt]);

  async function save(path: BookmarkPath, title: string) {
    if (!saved || saved.has(path) || saving.current.has(path)) return;
    const itemKind = path.startsWith(sources.hn.prefix) ? 'hn' : 'post';
    const source = sources[itemKind];
    const id = path.slice(source.prefix.length);
    if (!/^[1-9]\d*$/.test(id)) return;
    saving.current.add(path);
    setSaveStatus(previous => ({ ...previous, [path]: 'saving' }));
    try {
      const savedTitle = Array.from(title).slice(0, 255).join('');
      await axios.post(`${LITLOOP_API_URL}/links/save/`, {
        url: `${source.url}${id}`,
        title: savedTitle,
        tags: [source.tag],
      }, { headers: authHeader(), timeout: 12000 });
      const item = { path, kind: itemKind, title: savedTitle, createdAt: Date.now() } as const;
      setSaved(previous => new Map([[path, item], ...(previous ?? [])]));
      setSaveStatus(({ [path]: _, ...remaining }) => remaining);
    } catch {
      setSaveStatus(previous => ({ ...previous, [path]: 'error' }));
    } finally {
      saving.current.delete(path);
    }
  }

  return (
    <BookmarkContext.Provider value={{ signedIn, saved, failed, saveStatus, save }}>
      {failed && (
        <LoadError>
          <span role="alert">Couldn’t load bookmarks.</span>
          <BookmarkControl type="button" onClick={() => {
            setFailed(false);
            setAttempt(value => value + 1);
          }}>Retry</BookmarkControl>
        </LoadError>
      )}
      {children}
    </BookmarkContext.Provider>
  );
}

export function Bookmarks({ kind, children }: { kind?: BookmarkKind; children: ReactNode }) {
  const { authUser, isSignedIn } = useSelectAuthUser();
  const account = isSignedIn ? authUser?.id ?? authUser?.username ?? 'account' : 'guest';
  return <BookmarkSession key={`${account}:${kind ?? 'all'}`} kind={kind} signedIn={isSignedIn}>{children}</BookmarkSession>;
}

export function BookmarkList({ hackerNewsOnly = false }: { hackerNewsOnly?: boolean }) {
  const bookmarks = useContext(BookmarkContext);
  if (!bookmarks) return null;
  if (!bookmarks.signedIn) return <p><Link to="/login">Sign in</Link> to view your bookmarks.</p>;
  if (bookmarks.failed) return null;
  if (!bookmarks.saved) return <p role="status">Loading bookmarks…</p>;
  if (!bookmarks.saved.size) return <p>{hackerNewsOnly ? 'No Hacker News bookmarks yet.' : 'No bookmarks yet.'}</p>;

  return (
    <SavedList>
      {[...bookmarks.saved.values()].map(({ path, kind, title }) => (
        <li key={path}>
          <Link to={hackerNewsOnly ? `${path}?feed=bookmarks` : path}>
            {title || `${sources[kind].label} ${path.split('/').pop()}`}
          </Link>
          {!hackerNewsOnly && <small>{sources[kind].label}</small>}
        </li>
      ))}
    </SavedList>
  );
}

export function BookmarkButton({ path, title }: { path: BookmarkPath; title: string }) {
  const bookmarks = useContext(BookmarkContext);
  if (!bookmarks) return null;
  if (!bookmarks.signedIn) {
    return <BookmarkLink to="/login" aria-label="Sign in to bookmark"><LuBookmark aria-hidden="true" /> Bookmark</BookmarkLink>;
  }

  const saved = bookmarks.saved?.has(path);
  const status = bookmarks.saveStatus[path];

  return (
    <>
      {saved ? (
        <BookmarkLink to={BOOKMARKS_PATH}><LuBookmarkCheck aria-hidden="true" /> Bookmarked</BookmarkLink>
      ) : (
        <BookmarkControl type="button" disabled={!bookmarks.saved || status === 'saving'} onClick={() => bookmarks.save(path, title)}>
          <LuBookmark aria-hidden="true" /> {status === 'saving' ? 'Saving…' : 'Bookmark'}
        </BookmarkControl>
      )}
      {status === 'error' && <span role="alert">Couldn’t save bookmark.</span>}
    </>
  );
}

const SavedList = styled.ul`
  display: grid;
  gap: 8px;
  padding: 0;
  list-style: none;

  li {
    display: grid;
    gap: 4px;
    padding: 13px 15px;
    border: 1px solid color-mix(in srgb, var(--text) 16%, transparent);
    border-radius: 10px;
    background: var(--cardColor);
    overflow-wrap: anywhere;
  }

  a { color: var(--text); font-weight: 600; text-decoration: none; }
  a:hover, a:focus-visible { text-decoration: underline; }
  small { color: var(--textColor2, var(--grey)); }
`;

const LoadError = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin: 12px;
`;

const BookmarkLink = styled(Link)`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--text);
`;

const BookmarkControl = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 5px;
  border: 1px solid color-mix(in srgb, var(--text) 22%, transparent);
  border-radius: 4px;
  background: transparent;
  color: var(--text);
  font: inherit;
  cursor: pointer;

  &:hover:not(:disabled) { background: var(--sideBarHoverColor); }
  &:disabled { opacity: 0.65; cursor: default; }
`;

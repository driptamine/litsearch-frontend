import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { LuBookmark, LuBookmarkCheck } from 'react-icons/lu';
import axios from 'axios';
import { authHeader } from 'core/api/rest-helper';
import { LITLOOP_API_URL } from 'core/constants/urls';
import { hnItemIdFromURL, hnItemURL } from './api';
import { BookmarkControl, Card, Controls, ItemButton, Message, StoryList, StoryTitle } from './styles';

const bookmarkTag = 'hacker-news';
export const bookmarksPath = '/hn?feed=bookmarks';

type BookmarkState = {
  signedIn: boolean;
  saved: Map<number, string> | null;
  failed: boolean;
  saveStatus: Partial<Record<number, 'saving' | 'error'>>;
  save: (id: number, title: string) => Promise<void>;
};

const BookmarkContext = createContext<BookmarkState | null>(null);

async function getBookmarks(signal: AbortSignal) {
  const saved = new Map<number, string>();
  let totalPages = 1;
  for (let page = 1; page <= totalPages; page += 1) {
    const { data } = await axios.get<{ results: { url: string; title: string; hashtags: string[] }[]; total_pages: number }>(
      `${LITLOOP_API_URL}/links/search/`, {
        headers: authHeader(),
        params: { q: bookmarkTag, page, page_size: 100 },
        signal,
        timeout: 12000,
      },
    );
    totalPages = data.total_pages;
    for (const link of data.results) {
      const id = hnItemIdFromURL(link.url);
      if (id !== null && link.hashtags.includes(bookmarkTag) && !saved.has(id)) saved.set(id, link.title);
    }
  }
  return saved;
}

export function Bookmarks({ signedIn, children }: { signedIn: boolean; children: ReactNode }) {
  const [saved, setSaved] = useState<Map<number, string> | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [saveStatus, setSaveStatus] = useState<BookmarkState['saveStatus']>({});
  const saving = useRef(new Set<number>());

  useEffect(() => {
    if (!signedIn) return;
    const request = new AbortController();
    getBookmarks(request.signal).then(ids => {
      if (!request.signal.aborted) setSaved(ids);
    }).catch(() => {
      if (!request.signal.aborted) setFailed(true);
    });
    return () => request.abort();
  }, [signedIn, attempt]);

  async function save(id: number, title: string) {
    if (!saved || saved.has(id) || saving.current.has(id)) return;
    saving.current.add(id);
    setSaveStatus(previous => ({ ...previous, [id]: 'saving' }));
    try {
      const savedTitle = Array.from(title).slice(0, 255).join('');
      await axios.post(`${LITLOOP_API_URL}/links/save/`, {
        url: hnItemURL(id),
        title: savedTitle,
        tags: [bookmarkTag],
      }, { headers: authHeader(), timeout: 12000 });
      setSaved(previous => new Map([[id, savedTitle], ...(previous ?? [])]));
      setSaveStatus(({ [id]: _, ...remaining }) => remaining);
    } catch {
      setSaveStatus(previous => ({ ...previous, [id]: 'error' }));
    } finally {
      saving.current.delete(id);
    }
  }

  return (
    <BookmarkContext.Provider value={{ signedIn, saved, failed, saveStatus, save }}>
      {failed && (
        <Controls>
          <Message role="alert">Couldn’t load bookmarks.</Message>
          <ItemButton type="button" onClick={() => {
            setFailed(false);
            setAttempt(value => value + 1);
          }}>Retry</ItemButton>
        </Controls>
      )}
      {children}
    </BookmarkContext.Provider>
  );
}

export function BookmarkList() {
  const bookmarks = useContext(BookmarkContext);
  if (!bookmarks) return null;
  if (!bookmarks.signedIn) return <Message><Link to="/login">Sign in</Link> to view your bookmarks.</Message>;
  if (bookmarks.failed) return null;
  if (!bookmarks.saved) return <Message role="status">Loading bookmarks…</Message>;
  if (!bookmarks.saved.size) return <Message>No Hacker News bookmarks yet.</Message>;

  return (
    <StoryList>
      {[...bookmarks.saved].map(([id, title]) => (
        <Card key={id}>
          <StoryTitle><Link to={`/hn/${id}?feed=bookmarks`}>{title || `Hacker News item ${id}`}</Link></StoryTitle>
        </Card>
      ))}
    </StoryList>
  );
}

export function BookmarkButton({ id, title }: { id: number; title: string }) {
  const bookmarks = useContext(BookmarkContext);
  if (!bookmarks) return null;

  if (!bookmarks.signedIn) {
    return <Link to="/login" aria-label="Sign in to bookmark">Bookmark</Link>;
  }

  const saved = bookmarks.saved?.has(id);
  const status = bookmarks.saveStatus[id];

  return (
    <>
      {saved ? (
        <Link to={bookmarksPath}><LuBookmarkCheck aria-hidden="true" /> Bookmarked</Link>
      ) : (
        <BookmarkControl type="button" disabled={!bookmarks.saved || status === 'saving'} onClick={() => bookmarks.save(id, title)}>
          <LuBookmark aria-hidden="true" /> {status === 'saving' ? 'Saving…' : 'Bookmark'}
        </BookmarkControl>
      )}
      {status === 'error' && <span role="alert">Couldn’t save bookmark.</span>}
    </>
  );
}

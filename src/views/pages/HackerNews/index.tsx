import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { LuArrowLeft, LuExternalLink } from 'react-icons/lu';
import DOMPurify from 'dompurify';
import Comment from 'views/components/Comment';
import useDocumentTitle from 'views/components/useDocumentTitle';
import { feeds, getItem, getStoryIds, hnItemURL, storyURL, type HNFeed, type HNItem } from './api';
import {
  Card, Controls, Discussion, ExternalLink, FeedNav, FeedTab, Heading, ItemButton,
  Message, Metadata, Page, RichText, StoryHeading, StoryList, StoryTitle,
} from './styles';

function feedPath(feed: HNFeed) {
  return feed === 'top' ? '/hn' : `/hn?feed=${feed}`;
}

function isStory(item: HNItem) {
  return !item.deleted && !item.dead && Boolean(item.title) &&
    (item.type === 'story' || item.type === 'poll' || item.type === 'job');
}

function isComment(item: HNItem) {
  return item.type === 'comment' && (!(item.deleted || item.dead) || Boolean(item.kids?.length));
}

function plainText(html: string) {
  return DOMPurify.sanitize(html, { ALLOWED_TAGS: [], RETURN_DOM_FRAGMENT: true }).textContent ?? '';
}

function HNText({ text }: { text: string }) {
  const html = useMemo(() => DOMPurify.sanitize(text, {
    ALLOWED_TAGS: ['a', 'p', 'br', 'i', 'em', 'b', 'strong', 'code', 'pre', 'blockquote', 'ul', 'ol', 'li'],
    ALLOWED_ATTR: ['href', 'title'],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
  }), [text]);
  return <RichText dangerouslySetInnerHTML={{ __html: html }} />;
}

const relativeTime = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });

function ItemTime({ time }: { time?: number }) {
  if (time === undefined) return null;
  const date = new Date(time * 1000);
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
  const label = minutes >= 1440 ? relativeTime.format(-Math.floor(minutes / 1440), 'day')
    : minutes >= 60 ? relativeTime.format(-Math.floor(minutes / 60), 'hour')
    : minutes ? relativeTime.format(-minutes, 'minute') : 'just now';
  return <time dateTime={date.toISOString()} title={date.toLocaleString()}>{label}</time>;
}

type RequestState<T> = { status: 'loading' | 'error' } | { status: 'ready'; data: T };

function useHNRequest<T>(request: (signal: AbortSignal) => Promise<T>) {
  const [state, setState] = useState<RequestState<T>>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    request(controller.signal).then(data => {
      if (!controller.signal.aborted) setState({ status: 'ready', data });
    }).catch(() => {
      if (!controller.signal.aborted) setState({ status: 'error' });
    });
    return () => controller.abort();
  }, [request, attempt]);
  function retry() {
    setState({ status: 'loading' });
    setAttempt(value => value + 1);
  }
  return { state, retry };
}

type ItemListProps = {
  ids: number[];
  kind: 'stories' | 'comments' | 'replies';
  renderItem: (item: HNItem) => React.ReactNode;
};

function ItemList({ ids, kind, renderItem }: ItemListProps) {
  const [offset, setOffset] = useState(0);
  const [items, setItems] = useState<HNItem[]>([]);
  const [result, setResult] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const pageSize = kind === 'stories' ? 20 : 12;
  const nextOffset = Math.min(offset + pageSize, ids.length);

  useEffect(() => {
    const controller = new AbortController();
    const matches = kind === 'stories' ? isStory : isComment;
    Promise.all(ids.slice(offset, nextOffset).map(id => getItem(id, controller.signal))).then(page => {
      if (controller.signal.aborted) return;
      setItems(previous => [...previous, ...page.filter((item): item is HNItem => item !== null && matches(item))]);
      setResult('ready');
    }).catch(() => {
      if (!controller.signal.aborted) setResult('error');
    });
    return () => controller.abort();
  }, [ids, kind, offset, nextOffset, attempt]);

  if (ids.length === 0) return <Message>No {kind} yet.</Message>;
  return (
    <>
      {items.map(renderItem)}
      {result === 'loading' && <Message role="status">Loading {kind}…</Message>}
      {result === 'error' && (
        <Controls>
          <Message role="alert">Couldn’t load {kind}.</Message>
          <ItemButton type="button" onClick={() => {
            setResult('loading');
            setAttempt(value => value + 1);
          }}>Retry</ItemButton>
        </Controls>
      )}
      {result === 'ready' && nextOffset < ids.length && (
        <Controls>
          <ItemButton type="button" onClick={() => {
            setResult('loading');
            setOffset(nextOffset);
          }}>Load more {kind}</ItemButton>
        </Controls>
      )}
      {result === 'ready' && nextOffset === ids.length && items.length === 0 && <Message>No {kind} yet.</Message>}
    </>
  );
}

function StoryMetadata({ story, children }: { story: HNItem; children?: React.ReactNode }) {
  return (
    <Metadata>
      {story.score !== undefined && <span>{story.score} {story.score === 1 ? 'point' : 'points'}</span>}
      {story.by && <span>by {story.by}</span>}
      <ItemTime time={story.time} />
      {children}
    </Metadata>
  );
}

function StoryCard({ story, feed }: { story: HNItem; feed: HNFeed }) {
  const source = storyURL(story.url);
  const path = feed === 'top' ? `/hn/${story.id}` : `/hn/${story.id}?feed=${feed}`;
  const count = story.descendants ?? story.kids?.length ?? 0;
  return (
    <Card>
      <StoryTitle><Link to={path}>{plainText(story.title ?? '')}</Link></StoryTitle>
      <StoryMetadata story={story}>
        <Link to={path}>{count} {count === 1 ? 'comment' : 'comments'}</Link>
        {source && <a href={source.href} target="_blank" rel="noopener noreferrer">{source.hostname.replace(/^www\./, '')}</a>}
      </StoryMetadata>
    </Card>
  );
}

function HNComment({ item, depth }: { item: HNItem; depth: number }) {
  const removed = item.deleted || item.dead;
  const text = removed ? '[comment removed]' : (item.text ?? '');
  return (
    <Comment
      comment={{ id: item.id, username: removed ? undefined : item.by, text: plainText(text) }}
      depth={depth}
      readOnly
      content={<HNText text={text} />}
      metadata={(
        <Metadata>
          <ItemTime time={item.time} />
          <a href={hnItemURL(item.id)} target="_blank" rel="noopener noreferrer">Link</a>
          {!!item.kids?.length && <span>{item.kids.length} {item.kids.length === 1 ? 'reply' : 'replies'}</span>}
        </Metadata>
      )}
    >
      {item.kids?.length ? (
        <ItemList ids={item.kids} kind="replies" renderItem={reply => <HNComment key={reply.id} item={reply} depth={depth + 1} />} />
      ) : null}
    </Comment>
  );
}

function Feed({ feed }: { feed: HNFeed }) {
  const request = useCallback((signal: AbortSignal) => getStoryIds(feed, signal), [feed]);
  const { state, retry } = useHNRequest(request);
  return (
    <>
      <Heading>Hacker News</Heading>
      <FeedNav aria-label="Hacker News feeds">
        {(Object.keys(feeds) as HNFeed[]).map(key => (
          <FeedTab key={key} to={feedPath(key)} aria-current={key === feed ? 'page' : undefined}>
            {feeds[key]}
          </FeedTab>
        ))}
      </FeedNav>
      {state.status === 'loading' && <Message role="status">Loading Hacker News…</Message>}
      {state.status === 'error' && (
        <Controls>
          <Message role="alert">Couldn’t load Hacker News.</Message>
          <ItemButton type="button" onClick={retry}>Retry</ItemButton>
        </Controls>
      )}
      {state.status === 'ready' && (
        <StoryList>
          <ItemList ids={state.data} kind="stories" renderItem={story => <StoryCard key={story.id} story={story} feed={feed} />} />
        </StoryList>
      )}
    </>
  );
}

type StoryHeadline = { id: number; title: string };

function Story({ id, onTitle }: { id: number; onTitle: (headline: StoryHeadline) => void }) {
  const request = useCallback((signal: AbortSignal) => getItem(id, signal), [id]);
  const { state, retry } = useHNRequest(request);
  const story = state.status === 'ready' && state.data && isStory(state.data) ? state.data : null;
  const title = story?.title ? plainText(story.title) : '';
  useEffect(() => {
    if (title) onTitle({ id, title });
  }, [id, title, onTitle]);

  if (state.status !== 'ready') {
    return state.status === 'loading' ? <Message role="status">Loading story…</Message> : (
      <Controls>
        <Message role="alert">Couldn’t load this story.</Message>
        <ItemButton type="button" onClick={retry}>Retry</ItemButton>
      </Controls>
    );
  }
  if (!story) return <Message>This Hacker News story is unavailable.</Message>;
  const source = storyURL(story.url);
  return (
    <>
      <article>
        <StoryHeading as="h1">{title}</StoryHeading>
        <StoryMetadata story={story} />
        <Controls>
          {source && (
            <ExternalLink href={source.href} target="_blank" rel="noopener noreferrer">
              Open article <LuExternalLink size={14} aria-hidden="true" />
            </ExternalLink>
          )}
          <ExternalLink href={hnItemURL(id)} target="_blank" rel="noopener noreferrer">
            View on Hacker News <LuExternalLink size={14} aria-hidden="true" />
          </ExternalLink>
        </Controls>
        {story.text && <HNText text={story.text} />}
      </article>
      <Discussion aria-labelledby="hn-discussion">
        <h2 id="hn-discussion">Comments{story.descendants !== undefined ? ` (${story.descendants})` : ''}</h2>
        {story.kids?.length ? (
          <ItemList ids={story.kids} kind="comments" renderItem={item => <HNComment key={item.id} item={item} depth={0} />} />
        ) : <Message>No comments yet.</Message>}
      </Discussion>
    </>
  );
}

export default function HackerNewsPage() {
  const { storyId } = useParams<{ storyId?: string }>();
  const { search } = useLocation();
  const requestedFeed = new URLSearchParams(search).get('feed');
  const feed: HNFeed = requestedFeed && Object.prototype.hasOwnProperty.call(feeds, requestedFeed) ? requestedFeed as HNFeed : 'top';
  const [headline, setHeadline] = useState<StoryHeadline | null>(null);
  const numericId = Number(storyId);
  const id = storyId && /^[1-9]\d*$/.test(storyId) && Number.isSafeInteger(numericId) ? numericId : null;
  useDocumentTitle(headline?.id === id ? headline.title : 'Hacker News');

  return (
    <Page>
      {storyId ? (
        <>
          <FeedTab to={feedPath(feed)}><LuArrowLeft size={16} aria-hidden="true" /> Hacker News</FeedTab>
          {id !== null
            ? <Story key={storyId} id={id} onTitle={setHeadline} />
            : <Message>This Hacker News story is unavailable.</Message>}
        </>
      ) : <Feed key={feed} feed={feed} />}
    </Page>
  );
}

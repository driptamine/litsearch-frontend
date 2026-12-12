import React, { useState, useRef, useLayoutEffect, type FormEvent, type ReactNode } from 'react';
import { styled } from '@linaria/react';

const ShowReplies = ({ show, label, buttonRef, onClick }: {
  show: boolean;
  label: string;
  buttonRef?: React.Ref<HTMLButtonElement>;
  onClick: () => void;
}) => (
  <ShowRepliesWrap ref={buttonRef} type="button" aria-label={label} aria-expanded={show} onClick={onClick}>
    <ShowRepliesIcon>{show ? '−' : '+'}</ShowRepliesIcon>
  </ShowRepliesWrap>
);

type CommentData = {
  id: number;
  username?: string | null;
  avatar?: string | null;
  text: string;
  score?: number;
  replies?: CommentData[];
};

type CommentProps = {
  comment: CommentData;
  depth?: number;
  onReply?: (id: number | null) => void;
  replyToId?: number | null;
  onSubmitReply?: (text: string, id: number) => void | Promise<void>;
  onVote?: (id: number, vote: number) => void;
  readOnly?: boolean;
  headerMetadata?: ReactNode;
  content?: ReactNode;
  metadata?: ReactNode;
  children?: ReactNode;
};

function getScrollContainer(comment: HTMLElement): Element | null {
  for (let parent = comment.parentElement; parent && parent !== document.scrollingElement; parent = parent.parentElement) {
    if (parent.scrollHeight > parent.clientHeight && /^(auto|scroll|overlay)$/.test(getComputedStyle(parent).overflowY)) {
      return parent;
    }
  }
  return document.scrollingElement;
}

const Comment = ({
  comment,
  depth = 0,
  onReply,
  replyToId,
  onSubmitReply,
  onVote,
  readOnly = false,
  headerMetadata,
  content,
  metadata,
  children,
}: CommentProps) => {
  const [collapsed, setCollapsed] = useState(false);
  const [replies, setReplies] = useState<'unopened' | 'open' | 'closed'>(readOnly ? 'unopened' : 'open');
  const [replyText, setReplyText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [vote, setVote] = useState(0);

  const commentRef = useRef<HTMLDivElement>(null);
  const commentBodyRef = useRef<HTMLDivElement>(null);
  const threadlineRef = useRef<HTMLDivElement>(null);
  const nestedRef = useRef<HTMLDivElement>(null);
  const repliesToggleRef = useRef<HTMLButtonElement>(null);
  const collapsePosition = useRef<{ container: Element; top: number } | null>(null);
  const hasReplies = Boolean(children || comment.replies?.length);
  const showReplies = replies === 'open';

  useLayoutEffect(() => {
    const line = threadlineRef.current;
    if (!line) return;
    const nested = nestedRef.current;
    const closedToggle = showReplies ? null : repliesToggleRef.current;
    const resizeLine = () => {
      const replies = nested?.querySelectorAll(':scope > [data-thread-comment]');
      const last = replies?.item(replies.length - 1);
      const end = last ?? closedToggle;
      if (!end) {
        line.style.flex = '';
        line.style.height = '';
        return;
      }
      const bounds = end.getBoundingClientRect();
      const bottom = last ? bounds.top : bounds.top + bounds.height / 2;
      line.style.flex = '0 0 auto';
      line.style.height = `${Math.max(bottom - line.getBoundingClientRect().top, 0)}px`;
    };
    resizeLine();
    const observed = nested ?? (closedToggle ? commentBodyRef.current : null);
    if (!observed || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(resizeLine);
    observer.observe(observed);
    return () => observer.disconnect();
  });

  function rememberCommentPosition() {
    const element = commentRef.current;
    if (!element) return;
    const container = getScrollContainer(element);
    if (!container) return;
    const headerOffset = parseFloat(getComputedStyle(element).scrollMarginTop) || 0;
    const containerTop = container === document.scrollingElement
      ? 0 : container.getBoundingClientRect().top + container.clientTop;
    collapsePosition.current = {
      container,
      top: Math.max(element.getBoundingClientRect().top, headerOffset, containerTop),
    };
  }

  useLayoutEffect(() => {
    const position = collapsePosition.current;
    const element = commentRef.current;
    if (!position || !element) return;
    collapsePosition.current = null;
    const delta = element.getBoundingClientRect().top - position.top;
    if (Math.abs(delta) > 0.5) position.container.scrollBy({ top: delta, behavior: 'instant' });
  }, [collapsed, replies]);

  const toggleCollapse = () => {
    if (!collapsed) rememberCommentPosition();
    setCollapsed(current => !current);
  };

  const toggleReplies = () => {
    if (showReplies && hasReplies) rememberCommentPosition();
    setReplies(current => current === 'open' ? 'closed' : 'open');
  };

  const handleVote = (dir: number) => {
    const next = vote === dir ? 0 : dir;
    setVote(next);
    onVote?.(comment.id, next);
  };

  const isReplying = !readOnly && onReply && onSubmitReply && replyToId === comment.id;

  const handleReplySubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const val = replyText.trim();
    if (!val || !onSubmitReply) return;
    setSubmitting(true);
    try {
      await onSubmitReply(val, comment.id);
      setReplyText('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <StyledComment ref={commentRef} data-thread-comment="">
      <LeftBar data-thread-rail="">
        {depth > 0 && (
          <BranchConnector
            type="button"
            data-thread-branch=""
            aria-label={collapsed ? 'Expand reply' : 'Collapse reply'}
            aria-expanded={!collapsed}
            onClick={toggleCollapse}
          />
        )}
        {collapsed ? (
          <ShowReplies show={false} label="Expand comment" onClick={toggleCollapse} />
        ) : (
          <>
            {readOnly && !comment.avatar ? (
              <UserInitial aria-hidden="true">{comment.username?.[0]?.toUpperCase() ?? '–'}</UserInitial>
            ) : (
              <UserPic src={comment.avatar ?? undefined} alt="" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
            )}
            <Threadline ref={threadlineRef} onClick={toggleCollapse} />
          </>
        )}
      </LeftBar>

      {collapsed ? (
        <CollapsedRow onClick={toggleCollapse}>
          <CollapsedText>{comment.username || 'Anonymous'} — {comment.text}</CollapsedText>
        </CollapsedRow>
      ) : (
        <Right>
          <CommentContainer ref={commentBodyRef}>
            <CommentHeader>
              <Username>{comment.username || 'Anonymous'}</Username>
              {headerMetadata}
            </CommentHeader>
            {content ?? <CommentText>{comment.text}</CommentText>}
            {(!readOnly || hasReplies || metadata) && (
              <Stats>
                {(!readOnly || hasReplies) && (
                  <ShowReplies
                    show={showReplies}
                    label={showReplies ? 'Hide replies' : 'Show replies'}
                    buttonRef={repliesToggleRef}
                    onClick={toggleReplies}
                  />
                )}
                {readOnly ? metadata : (
                  <>
                    <VoteBtn direction="up" onClick={() => handleVote(1)} active={vote === 1}>↑</VoteBtn>
                    <VoteScore vote={vote}>{(comment.score || 0) + vote}</VoteScore>
                    <VoteBtn direction="down" onClick={() => handleVote(-1)} active={vote === -1}>↓</VoteBtn>
                    {onReply && <ReplyBtn onClick={() => onReply(comment.id)}>Reply</ReplyBtn>}
                  </>
                )}
              </Stats>
            )}
            {isReplying && (
              <ReplyForm onSubmit={handleReplySubmit}>
                <ReplyInput
                  autoFocus
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write a reply..."
                />
                <ReplyActionRow>
                  <CancelBtn type="button" onClick={() => onReply?.(null)}>Cancel</CancelBtn>
                  <ReplyPostBtn type="submit" disabled={!replyText.trim() || submitting}>
                    {submitting ? <Spinner /> : 'Reply'}
                  </ReplyPostBtn>
                </ReplyActionRow>
              </ReplyForm>
            )}
          </CommentContainer>

          {hasReplies && (showReplies || (readOnly && replies === 'closed')) && (
            <NestedCommentsContainer
              ref={showReplies ? nestedRef : null}
              hidden={!showReplies}
              data-flat-indent={readOnly && depth >= 4 ? '' : undefined}
            >
              {children ?? comment.replies?.map((reply) => (
                <Comment
                  key={reply.id}
                  comment={reply}
                  depth={depth + 1}
                  onReply={onReply}
                  replyToId={replyToId}
                  onSubmitReply={onSubmitReply}
                />
              ))}
            </NestedCommentsContainer>
          )}
        </Right>
      )}
    </StyledComment>
  );
};

const StyledComment = styled.div`
  --comment-avatar-size: 30px;
  --comment-gutter: 10px;
  --comment-pad: 12px;
  --comment-action-gap: 8px;
  --comment-line-width: 2px;
  --comment-indent: calc(var(--comment-avatar-size) + var(--comment-gutter));
  --comment-toggle-offset: calc(var(--comment-indent) + var(--comment-pad) + 1px);
  --comment-line: color-mix(in srgb, var(--text) 25%, var(--navBg));
  --comment-edge: color-mix(in srgb, var(--text) 13%, transparent);
  --comment-surface: color-mix(in srgb, var(--cardColor) 68%, var(--navBg));
  --comment-muted: color-mix(in srgb, var(--text) 72%, var(--comment-surface));

  display: flex;
  min-width: 0;
  margin-block-start: 16px;
  scroll-margin-top: 60px;
  color: var(--text);
  font: 0.94rem/1.55 system-ui, -apple-system, BlinkMacSystemFont, sans-serif;

  @media (max-width: 600px) {
    --comment-avatar-size: 24px;
    --comment-gutter: 8px;
    --comment-pad: 10px;
    margin-block-start: 12px;
  }
`;

const LeftBar = styled.div`
  margin-inline-end: var(--comment-gutter);
  display: flex;
  flex-direction: column;
  align-items: center;
  flex: 0 0 var(--comment-avatar-size);
  position: relative;
`;

const BranchConnector = styled.button`
  position: absolute;
  top: 0;
  inset-inline-end: 100%;
  width: calc(var(--comment-indent) - (var(--comment-avatar-size) - var(--comment-line-width)) / 2);
  height: calc((var(--comment-avatar-size) + var(--comment-line-width)) / 2);
  box-sizing: border-box;
  border: 0;
  padding: 0;
  background: transparent;
  border-inline-start: var(--comment-line-width) solid var(--comment-line);
  border-block-end: var(--comment-line-width) solid var(--comment-line);
  border-end-start-radius: 9px;
  cursor: pointer;

  &::after {
    content: '';
    position: absolute;
    inset-block: -6px -12px;
    inset-inline: 0;
  }

  &:hover, &:focus-visible { border-color: var(--comment-muted); }
`;

const Right = styled.div`
  flex: 1 1 auto;
  min-width: 0;
  max-width: 100%;
`;

const UserPic = styled.img`
  height: var(--comment-avatar-size);
  width: var(--comment-avatar-size);
  flex-shrink: 0;
  border-radius: 50%;
  display: inline-block;
  object-fit: cover;
`;

const UserInitial = styled.span`
  display: grid;
  place-items: center;
  width: var(--comment-avatar-size);
  height: var(--comment-avatar-size);
  flex-shrink: 0;
  border-radius: 50%;
  background: color-mix(in srgb, var(--titleColor) 14%, var(--comment-surface));
  color: var(--text);
  font-size: 0.75rem;
  font-weight: 600;
`;

const Threadline = styled.div`
  width: 100%;
  box-sizing: border-box;
  padding-inline: calc((var(--comment-avatar-size) - var(--comment-line-width)) / 2);
  flex: 1;
  background-color: var(--comment-line);
  background-clip: content-box;
  cursor: pointer;
  &:hover { background-color: var(--comment-muted); }
`;

const ShowRepliesWrap = styled.button`
  width: var(--comment-avatar-size);
  height: var(--comment-avatar-size);
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  color: var(--comment-muted);
  font: 600 0.94rem/1 system-ui, sans-serif;
  border-radius: 50%;
  border: 1px solid var(--comment-line);
  padding: 0;
  user-select: none;
  flex-shrink: 0;
  background: var(--comment-surface);
  z-index: 1;

  &:hover,
  &:focus-visible {
    color: var(--text);
    border-color: var(--comment-muted);
  }
`;

const ShowRepliesIcon = styled.span``;

const CommentContainer = styled.div`
  position: relative;
  width: fit-content;
  max-width: 100%;
  box-sizing: border-box;
  padding: 10px var(--comment-pad);
  border: 1px solid var(--comment-edge);
  border-radius: 12px;
  background: var(--comment-surface);
`;

const CommentText = styled.p`
  margin: 0;
  overflow-wrap: anywhere;
`;

const CommentHeader = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 2px 8px;
  margin-block-end: 5px;

  > a {
    color: var(--comment-muted);
    font-size: 0.75rem;
    white-space: nowrap;
    text-decoration: underline;
    text-underline-offset: 2px;
  }
`;

const Username = styled.span`
  min-width: 0;
  font-size: 0.82rem;
  font-weight: 700;
  line-height: 1.3;
  overflow-wrap: anywhere;
`;

const NestedCommentsContainer = styled.div`
  margin-block-start: 8px;

  &[data-flat-indent] {
    margin-inline-start: calc(-1 * var(--comment-indent));

    > [data-thread-comment] > [data-thread-rail] > [data-thread-branch] {
      display: none;
    }
  }
`;

const CollapsedRow = styled.div`
  display: flex;
  align-items: center;
  align-self: flex-start;
  min-width: 0;
  min-height: var(--comment-avatar-size);
  max-width: 100%;
  box-sizing: border-box;
  cursor: pointer;
  padding-inline: var(--comment-pad);
  border: 1px solid var(--comment-edge);
  border-radius: 10px;
  background: var(--comment-surface);
`;

const CollapsedText = styled.span`
  font-size: 0.82rem;
  color: var(--comment-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const VoteBtn = styled.button<{ direction: 'up' | 'down'; active: boolean }>`
  background: none;
  border: none;
  color: ${p => p.direction === 'up'
    ? (p.active ? '#ff4500' : 'var(--comment-muted)')
    : (p.active ? '#7193ff' : 'var(--comment-muted)')};
  font-size: 1rem;
  font-weight: 700;
  cursor: pointer;
  padding: 0 4px;
  line-height: 1;
  border-radius: 2px;
  &:hover { color: ${p => p.direction === 'up' ? '#ff4500' : '#7193ff'}; }
`;

const VoteScore = styled.span<{ vote: number }>`
  font-size: 0.75rem;
  font-weight: 600;
  color: ${p => p.vote === 1 ? '#ff4500' : p.vote === -1 ? '#7193ff' : 'var(--comment-muted)'};
  min-width: 1.5em;
  text-align: center;
`;

const Stats = styled.div`
  display: flex;
  align-items: center;
  gap: var(--comment-action-gap);
  margin-block-start: 8px;

  > ${ShowRepliesWrap} {
    margin-inline-start: calc(-1 * var(--comment-toggle-offset));
    margin-inline-end: calc(var(--comment-toggle-offset) - var(--comment-avatar-size) - var(--comment-action-gap));
  }

  > div { color: var(--comment-muted); }
`;

const ReplyBtn = styled.button`
  background: none;
  border: none;
  color: var(--titleColor);
  cursor: pointer;
  font-size: 0.8rem;
  padding: 2px 8px;
  border-radius: 4px;
  &:hover { background: rgba(26, 115, 232, 0.1); }
`;

const ReplyForm = styled.form`
  margin-top: 8px;
`;

const ReplyInput = styled.input`
  width: 100%;
  padding: 8px 12px;
  border-radius: 6px;
  border: 1px solid var(--comment-line);
  background: var(--inputBg);
  color: var(--text);
  font-size: 0.9rem;
  outline: none;
  box-sizing: border-box;
  &:focus { border-color: #1a73e8; }
`;

const ReplyActionRow = styled.div`
  display: flex;
  gap: 8px;
  margin-top: 6px;
  justify-content: flex-end;
`;

const CancelBtn = styled.button`
  background: none;
  border: none;
  color: var(--comment-muted);
  cursor: pointer;
  font-size: 0.85rem;
  padding: 4px 12px;
  &:hover { color: var(--text); }
`;

const ReplyPostBtn = styled.button`
  padding: 4px 16px;
  border-radius: 6px;
  border: none;
  background: #1a73e8;
  color: #fff;
  font-weight: 600;
  cursor: pointer;
  font-size: 0.85rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 4.5rem;
  &:disabled { opacity: 0.4; cursor: default; }
  &:hover:not(:disabled) { background: #1557b0; }
`;

const Spinner = styled.span`
  width: 14px;
  height: 14px;
  border: 2px solid rgba(255,255,255,0.3);
  border-top-color: #fff;
  border-radius: 50%;
  animation: spin 0.6s linear infinite;
  @keyframes spin { to { transform: rotate(360deg); } }
`;

export default Comment;

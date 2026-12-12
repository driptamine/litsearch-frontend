import { styled } from '@linaria/react';
import { Link } from 'react-router-dom';
import { StyledTypography } from 'views/styledComponents/Typography';

export const Page = styled.main`
  width: 100%;
  max-width: 860px;
  margin: 0 auto;
  padding: clamp(16px, 4vw, 32px) clamp(12px, 3vw, 24px) 48px;
  box-sizing: border-box;
  color: var(--text);

  > a:first-child { margin-bottom: 12px; }
`;

export const Heading = styled.h1`
  margin: 0 0 12px;
  font-size: clamp(1.45rem, 4vw, 2rem);
  line-height: 1.2;
  overflow-wrap: anywhere;
`;

export const StoryHeading = styled(StyledTypography)`
  margin: 0 0 12px;
  font-size: clamp(1.45rem, 4vw, 2rem);
  line-height: 1.2;
  overflow-wrap: anywhere;
`;

export const FeedNav = styled.nav`
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-bottom: 14px;
`;

export const FeedTab = styled(Link)`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 9px 12px;
  border-radius: 8px;
  color: var(--text);
  text-decoration: none;
  font-size: 0.9rem;

  &:hover, &[aria-current='page'] { background: var(--sideBarHoverColor); }
  &[aria-current='page'] { font-weight: 650; }

`;

export const StoryList = styled.div`
  display: grid;
  gap: 8px;
`;

export const Card = styled.article`
  padding: 13px 15px;
  border: 1px solid color-mix(in srgb, var(--text) 16%, transparent);
  border-radius: 10px;
  background: var(--cardColor);
`;

export const StoryTitle = styled.h2`
  margin: 0 0 6px;
  font-size: 1rem;
  line-height: 1.35;
  overflow-wrap: anywhere;

  a { color: inherit; text-decoration: none; }
  a:hover { text-decoration: underline; }
`;

export const Metadata = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
  color: var(--textColor2, var(--grey));
  font-size: 0.8rem;
  overflow-wrap: anywhere;

  a { display: inline-flex; align-items: center; gap: 4px; color: var(--text); text-decoration: underline; text-underline-offset: 2px; }
`;

export const ReplyCount = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
`;

export const BookmarkControl = styled.button`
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

export const Controls = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-block: 12px;
`;

export const ItemButton = styled.button`
  padding: 8px 12px;
  border: 1px solid color-mix(in srgb, var(--text) 22%, transparent);
  border-radius: 8px;
  background: var(--cardColor);
  color: var(--text);
  font: inherit;
  font-size: 0.85rem;
  cursor: pointer;

  &:hover { background: var(--sideBarHoverColor); }
`;

export const ExternalLink = styled.a`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  border-radius: 8px;
  background: var(--cardColor);
  color: var(--text);
  font-size: 0.9rem;
  text-decoration: none;

  &:hover { background: var(--sideBarHoverColor); }
`;

export const Discussion = styled.section`
  margin-top: 24px;
  padding-top: 16px;
  border-top: 1px solid color-mix(in srgb, var(--text) 20%, transparent);

  h2 { margin: 0; font-size: 1.15rem; }
`;

export const Message = styled.p`
  margin: 10px 0;
  color: var(--textColor2, var(--grey));
  font-size: 0.93rem;
`;

export const RichText = styled.div`
  max-width: 100%;
  font-size: 0.95rem;
  line-height: 1.55;
  overflow-wrap: anywhere;

  p { margin: 0 0 0.55em; }
  p:last-child { margin-bottom: 0; }
  a { color: var(--titleColor, var(--text)); text-decoration: underline; }
  pre { max-width: 100%; overflow: auto; white-space: pre-wrap; }
  blockquote { margin-left: 0; padding-left: 10px; border-left: 2px solid var(--grey); }
`;

import { styled } from '@linaria/react';
import { BookmarkList, Bookmarks } from 'views/components/Bookmarks';
import useDocumentTitle from 'views/components/useDocumentTitle';

export default function BookmarksPage() {
  useDocumentTitle('Bookmarks');
  return (
    <Page>
      <h1>Bookmarks</h1>
      <Bookmarks><BookmarkList /></Bookmarks>
    </Page>
  );
}

const Page = styled.main`
  width: 100%;
  max-width: 860px;
  margin: 0 auto;
  padding: clamp(16px, 4vw, 32px) clamp(12px, 3vw, 24px) 48px;
  box-sizing: border-box;
  color: var(--text);

  h1 { margin: 0 0 12px; font-size: clamp(1.45rem, 4vw, 2rem); }
`;

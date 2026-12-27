import { useEffect, useState } from 'react';
import { FaAndroid } from 'react-icons/fa';
import { styled } from '@linaria/react';
import useDocumentTitle from 'views/components/useDocumentTitle';

type Release = { tag: string; url: string; size: number; sha256: string };

export default function DownloadPage() {
  useDocumentTitle('Download APK — LitLoop');
  const [release, setRelease] = useState<Release>();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/download/latest.json', { signal: controller.signal, cache: 'no-store' })
      .then(async response => {
        if (!response.ok) throw new Error('Unavailable');
        const data: Release = await response.json();
        const url = new URL(data.url);
        if (url.origin !== 'https://github.com' ||
          !url.pathname.startsWith('/driptamine/litloop-android/releases/download/') ||
          !url.pathname.endsWith('/LitLoop-Android.apk') || !/^android-\d+-\d+$/.test(data.tag) ||
          !Number.isSafeInteger(data.size) || data.size <= 0 || !/^[a-f0-9]{64}$/.test(data.sha256)) {
          throw new Error('Invalid release');
        }
        if (!controller.signal.aborted) { setRelease(data); setFailed(false); }
      }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [attempt]);
  return <Page>
    <Card>
      <Icons><Icon src="/purple-tiny-favicon.png" alt="LitLoop" /><FaAndroid size={44} color="#3ddc84" role="img" aria-label="Android" /></Icons>
      <h1>Download APK</h1>
      {release ? <>
        <Download href={release.url} download="LitLoop-Android.apk">Download APK</Download>
        <Meta>Build {release.tag.split('-')[1]} · {(release.size / 1048576).toFixed(1)} MiB</Meta>
        <details><summary>SHA-256 checksum</summary><Digest>{release.sha256}</Digest></details>
      </> : failed ? <>
        <p role="alert">Could not load the APK information.</p>
        <Retry onClick={() => retry(value => value + 1)}>Try again</Retry>
      </> : <p role="status">Checking the latest build…</p>}
      <Hint>Open the downloaded file on your Android device. If prompted, allow installation from your browser.</Hint>
    </Card>
  </Page>;
}

const Page = styled.main`
  min-height: 70vh; display: grid; place-items: center; padding: 32px 16px 120px;
`;
const Card = styled.section`
  width: 100%; max-width: 500px; box-sizing: border-box; padding: 32px 24px;
  border: 1px solid #ffffff24; border-radius: 28px; background: #19171f; color: #fff;
  text-align: center; h1 { font-size: 28px; margin: 16px 0; } p { line-height: 1.6; color: #c9c4d2; }
  details { margin-top: 24px; color: #c9c4d2; font-size: 12px; } summary { cursor: pointer; }
`;
const Icons = styled.div`display: flex; align-items: center; justify-content: center; gap: 18px;`;
const Icon = styled.img`width: 64px; height: 64px; object-fit: contain;`;
const Download = styled.a`
  display: block; margin-top: 28px; padding: 16px 24px; border-radius: 24px;
  background: #ba83ff; color: #17111f; font-size: 18px; font-weight: 700; text-decoration: none;
  &:hover { background: #cba2ff; } &:focus-visible { outline: 3px solid white; outline-offset: 4px; }
`;
const Meta = styled.div`margin-top: 12px; color: #aaa3b7; font-size: 14px;`;
const Hint = styled.p`font-size: 13px; margin-top: 28px;`;
const Digest = styled.code`display: block; overflow-wrap: anywhere; padding-top: 12px;`;
const Retry = styled.button`padding: 12px 20px; border: 0; border-radius: 20px; cursor: pointer;`;

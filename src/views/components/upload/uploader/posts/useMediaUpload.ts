import { useState, useCallback, useRef } from 'react';
import axios from 'axios';
import { LITLOOP_API_URL } from 'core/constants/urls';
import { authHeader } from 'core/api/rest-helper';
import { extractAudioMetadata } from 'core/utils/extractAudioMetadata';

const CHUNK_SIZE = 5 * 1024 * 1024;
export type UploadState = {
  loaded: number;
  total: number;
  filename: string;
  phase: 'preparing' | 'uploading' | 'saving' | 'complete' | 'error';
};
export const uploadPercent = (state: UploadState) =>
  state.phase === 'complete'
    ? 100
    : Math.min(99, Math.floor((100 * state.loaded) / Math.max(1, state.total)));

export async function uploadMediaFile(
  file: File,
  mediaType: string,
  albumId?: number,
  update: (state: UploadState) => void = () => {},
) {
  let loaded = 0;
  const report = (phase: UploadState['phase'], bytes = loaded) =>
    update({ filename: file.name, total: file.size, loaded: bytes, phase });
  report('preparing');
  if (!file.size) throw new Error('The file is empty.');
  const apiPrefix = mediaType === 'track' ? 'tracks' : mediaType === 'photo' ? 'photos' : 'videos';
  const audioMeta = mediaType === 'track' ? await extractAudioMetadata(file) : null;
  const init = await axios.post(
    `${LITLOOP_API_URL}/${apiPrefix}/create_presigned_url/`,
    {
      filename: `${file.name}-${Date.now()}`,
      content_type: file.type,
      media_type: mediaType,
    },
    { headers: { 'Content-Type': 'application/json', ...authHeader() } },
  );
  const { upload_id, key } = init.data;
  const parts: { PartNumber: number; ETag: string }[] = [];
  for (let start = 0, partNumber = 1; start < file.size; start += CHUNK_SIZE, partNumber++) {
    const blob = file.slice(start, Math.min(start + CHUNK_SIZE, file.size));
    const presign = await axios.post(
      `${LITLOOP_API_URL}/${apiPrefix}/get_presigned_url/`,
      {
        upload_id,
        key,
        part_number: partNumber,
      },
      { headers: { 'Content-Type': 'application/json', ...authHeader() } },
    );
    let sent = 0;
    let finished = false;
    const completedBeforePart = loaded;
    report('uploading');
    const response = await axios.put(presign.data.url, blob, {
      headers: { 'Content-Type': file.type },
      onUploadProgress: (event) => {
        if (finished) return;
        sent = Math.max(sent, Math.min(blob.size, event.loaded));
        report('uploading', completedBeforePart + sent);
      },
    }).finally(() => { finished = true; });
    parts.push({
      PartNumber: partNumber,
      ETag: (response.headers.etag || response.headers.ETag || '').replace(/"/g, ''),
    });
    loaded += blob.size;
    report('uploading');
  }
  report('saving');
  const complete = await axios.post(
    `${LITLOOP_API_URL}/${apiPrefix}/complete_upload/`,
    {
      upload_id,
      key,
      parts,
      media_type: mediaType,
      ...(albumId ? { album_id: albumId } : {}),
      ...(audioMeta ? { name: audioMeta.title, artist: audioMeta.artist, duration: audioMeta.duration } : {}),
    },
    { headers: { 'Content-Type': 'application/json', ...authHeader() } },
  );
  report('complete');
  return {
    ...complete.data,
    ...(audioMeta ? { name: audioMeta.title, artist: audioMeta.artist, duration: audioMeta.duration } : {}),
  };
}

export function useMediaUpload() {
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadState, setUploadState] = useState<UploadState>();
  const [errors, setErrors] = useState<string[]>([]);
  const active = useRef(false);

  const uploadFiles = useCallback(async (files: File[], mediaType: string, albumId?: number) => {
    if (active.current || !files.length) return [];
    active.current = true;
    setIsUploading(true);
    setProgress(0);
    setErrors([]);
    const results = [];
    const failed: string[] = [];
    const total = files.reduce((sum, file) => sum + file.size, 0);
    let transferred = 0;
    let last: UploadState = { loaded: 0, total, filename: files[0].name, phase: 'preparing' };
    setUploadState(last);
    try {
      for (const file of files) {
        let sent = 0;
        try {
          const result = await uploadMediaFile(file, mediaType, albumId, (state) => {
            sent = state.loaded;
            last = {
              ...state,
              loaded: transferred + sent,
              total,
              phase: state.phase === 'complete' ? 'saving' : state.phase,
            };
            setUploadState(last);
            setProgress(uploadPercent(last));
          });
          results.push(result);
        } catch {
          failed.push(file.name);
          setErrors([...failed]);
        }
        transferred += sent;
      }
      last = { ...last, loaded: transferred, phase: failed.length ? 'error' : 'complete' };
      setUploadState(last);
      setProgress(uploadPercent(last));
      return results;
    } finally {
      active.current = false;
      setIsUploading(false);
    }
  }, []);
  return { uploadFiles, isUploading, progress, uploadState, errors };
}

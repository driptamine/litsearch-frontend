import { styled } from '@linaria/react';
import type { UploadState } from './useMediaUpload';

type Props = { progress: number; state?: UploadState; errors?: string[] };
export function UploadProgress({ progress, state, errors = [] }: Props) {
  const phase = state?.phase;
  const label =
    phase === 'saving'
      ? 'Saving on server…'
      : phase === 'preparing'
        ? 'Preparing upload…'
        : phase === 'complete'
          ? 'Uploaded'
          : phase === 'error'
            ? 'Upload incomplete'
            : 'Uploading…';
  return (
    <Section aria-live="polite">
      <Row>
        <span>{label}</span>
        <strong>{progress}%</strong>
      </Row>
      {state?.filename && <Filename title={state.filename}>{state.filename}</Filename>}
      <Bar
        aria-label={state?.filename ? `Upload ${state.filename}` : 'Upload progress'}
        value={progress}
        max={100}
      />
      {state && (
        <Bytes>
          {(state.loaded / 1048576).toFixed(1)} / {(state.total / 1048576).toFixed(1)} MiB
        </Bytes>
      )}
      {!!errors.length && (
        <Failure role="alert">
          Could not upload: {errors.join(', ')}. Select the failed files to retry.
        </Failure>
      )}
    </Section>
  );
}
const Section = styled.div`
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  padding: 12px;
  text-align: left;
`;
const Row = styled.div`
  display: flex;
  justify-content: space-between;
  gap: 12px;
  font-size: 14px;
`;
const Filename = styled.div`
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  margin-top: 8px;
  font-size: 12px;
  opacity: 0.8;
`;
const Bar = styled.progress`
  display: block;
  width: 100%;
  height: 8px;
  margin-top: 10px;
  border: 0;
  border-radius: 4px;
  overflow: hidden;
  background: #ffffff24;
  accent-color: #b284ff;
  &::-webkit-progress-bar {
    background: #ffffff24;
    border-radius: 4px;
  }
  &::-webkit-progress-value {
    background: #b284ff;
    border-radius: 4px;
  }
  &::-moz-progress-bar {
    background: #b284ff;
    border-radius: 4px;
  }
`;
const Bytes = styled.div`
  margin-top: 6px;
  font-size: 12px;
  opacity: 0.8;
`;
const Failure = styled.div`
  color: #ff9898;
  margin-top: 8px;
  font-size: 13px;
`;

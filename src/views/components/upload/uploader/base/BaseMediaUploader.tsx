import React, { useState, useRef, useEffect, useImperativeHandle, forwardRef } from 'react';
import { styled } from '@linaria/react';
import { uploadMediaFile, uploadPercent, type UploadState } from '../posts/useMediaUpload';
import { UploadProgress } from '../posts/UploadProgress';
import { IoIosCloseCircle } from 'react-icons/io';

const MAX_FILE_SIZE = 100 * 1024 * 1024;

export const BaseMediaUploader = forwardRef(({ mediaType, onUploadComplete, label, droppedFiles, hideUI = false, autoUpload = false }, ref) => {
  const [files, setFiles] = useState<File[]>([]);
  const [progressMap, setProgressMap] = useState<Record<string, number>>({});
  const [fileLinks, setFileLinks] = useState<Record<string, string | undefined>>({});
  const [uploadStates, setUploadStates] = useState<Record<string, UploadState>>({});
  const [uploadErrors, setUploadErrors] = useState<Record<string, string[]>>({});
  const uploading = useRef(false);
  const [isUploading, setIsUploading] = useState(false);
  const [showDropZone, setShowDropZone] = useState(false);
  const dragCounter = useRef(0);
  const inputRef = useRef();

  useImperativeHandle(ref, () => ({
    triggerFileInput: () => {
      inputRef.current?.click();
    }
  }));

  const allowedMediaTypes = Array.isArray(mediaType) ? mediaType : [mediaType];

  useEffect(() => {
    if (droppedFiles && droppedFiles.length > 0) {
      handleExternalFiles(droppedFiles);
    }
  }, [droppedFiles]);

  useEffect(() => {
    if (autoUpload && files.length > 0 && !isUploading) {
      // Check if there are any files that haven't started uploading yet
      const filesToUpload = files.filter(file => !fileLinks[file.name] && progressMap[file.name] === undefined);
      if (filesToUpload.length > 0) {
        handleUpload();
      }
    }
  }, [files, autoUpload, isUploading, fileLinks, progressMap]);

  const handleExternalFiles = async (fileList: FileList | File[]) => {
    const filteredByVideo = await filterValidVideos(Array.from(fileList));
    const validFiles = filterAllowedMedia(filteredByVideo);
    setFiles(prev => [...prev, ...validFiles]);
  };

  const getMediaType = (mimeType) => {
    if (mimeType.startsWith("video/")) return "video";
    if (mimeType.startsWith("image/")) return "photo";
    if (mimeType.startsWith("audio/")) return "track";
    return "other";
  };

  const filterValidVideos = async (fileList: File[]): Promise<File[]> => {
    const results = await Promise.all(
      fileList.map(file =>
        new Promise<File | null>((resolve) => {
          if (file.type.startsWith("video/")) {
            const url = URL.createObjectURL(file);
            const video = document.createElement("video");
            video.preload = "metadata";
            video.onloadedmetadata = () => {
              URL.revokeObjectURL(url);
              if (video.duration <= 900) {
                resolve(file);
              } else {
                alert(`${file.name} is longer than 15 minutes and will be skipped.`);
                resolve(null);
              }
            };
            video.src = url;
          } else {
            resolve(file);
          }
        })
      )
    );
    return results.filter((file): file is File => !!file);
  };

  const filterAllowedMedia = (fileList: File[]) => {
    const accepted: File[] = [];
    const rejected: string[] = [];

    fileList.forEach(file => {
      const type = getMediaType(file.type);
      if (allowedMediaTypes.includes(type)) {
        accepted.push(file);
      } else {
        rejected.push(file.name);
      }
    });

    if (rejected.length > 0) {
      alert(`These files are not allowed: ${rejected.join(', ')}`);
    }

    return accepted;
  };

  const handleFileChange = async (e) => {
    const selectedFiles = Array.from(e.target.files as FileList);
    const filteredByVideo = await filterValidVideos(selectedFiles);
    const validFiles = filterAllowedMedia(filteredByVideo);
    setFiles(prev => [...prev, ...validFiles]);
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    dragCounter.current = 0;
    setShowDropZone(false);
    const droppedFiles = Array.from(e.dataTransfer.files as FileList);
    const filteredByVideo = await filterValidVideos(droppedFiles);
    const validFiles = filterAllowedMedia(filteredByVideo);
    setFiles(prev => [...prev, ...validFiles]);
  };

  const handleDragEnter = (e) => {
    e.preventDefault();
    dragCounter.current += 1;
    setShowDropZone(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    dragCounter.current -= 1;
    if (dragCounter.current <= 0) {
      setShowDropZone(false);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleUpload = async () => {
    if (!files.length || uploading.current) return;
    uploading.current = true;
    setIsUploading(true);
    try {
      await Promise.all(files.filter(file => !fileLinks[file.name]).map(async file => {
        setProgressMap(prev => ({ ...prev, [file.name]: 0 }));
        setUploadErrors(prev => ({ ...prev, [file.name]: [] }));
        try {
          if (file.size > MAX_FILE_SIZE) throw new Error('File exceeds 100 MiB');
          const type = getMediaType(file.type);
          const result = await uploadMediaFile(file, type, undefined, state => {
            setUploadStates(prev => ({ ...prev, [file.name]: state }));
            setProgressMap(prev => ({ ...prev, [file.name]: uploadPercent(state) }));
          });
          setFileLinks(prev => ({ ...prev, [file.name]: result.location }));
          onUploadComplete?.(result.id, type, {
            name: result.name || result.resource?.name || result.resource?.title || file.name,
            artist: result.artist || result.resource?.artist || '',
            duration: result.duration || result.resource?.duration || 0,
          });
        } catch {
          setUploadStates(prev => ({ ...prev, [file.name]: {
            loaded: prev[file.name]?.loaded || 0, total: file.size, filename: file.name, phase: 'error',
          }}));
          setUploadErrors(prev => ({ ...prev, [file.name]: [file.size > MAX_FILE_SIZE ? `${file.name} exceeds 100 MiB` : file.name] }));
        }
      }));
    } finally {
      uploading.current = false;
      setIsUploading(false);
    }
  };

  const handleRemoveFile = (fileName) => {
    setUploadStates(prev => {
      const next = { ...prev };
      delete next[fileName];
      return next;
    });
    setUploadErrors(prev => {
      const next = { ...prev };
      delete next[fileName];
      return next;
    });
    setFiles(prev => prev.filter(file => file.name !== fileName));
    setProgressMap(prev => {
      const newMap = { ...prev };
      delete newMap[fileName];
      return newMap;
    });
    setFileLinks(prev => {
      const newLinks = { ...prev };
      delete newLinks[fileName];
      return newLinks;
    });
  };

  const renderMediaPreview = (fileName, url, type) => {
    if (type.startsWith("image/")) {
      return <img src={url} alt={fileName} style={{ maxWidth: "100%", maxHeight: "300px" }} />;
    }
    if (type.startsWith("audio/")) {
      return <audio controls src={url} style={{ width: "100%", maxWidth: "300px" }} />;
    }
    if (type.startsWith("video/")) {
      return <video controls src={url} width="100%" height="auto" style={{ maxWidth: "400px" }} />;
    }
    return <p>Unsupported media type</p>;
  };

  return (
    <div>
      {!hideUI && (
        <Wrapper
          onDragEnter={handleDragEnter}
          onDragLeave={handleDragLeave}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
        >
          {label} Here
          {showDropZone && (
            <DropZone onClick={() => inputRef.current.click()}>
              <p>Drop files to upload</p>
            </DropZone>
          )}
        </Wrapper>
      )}

      {(!hideUI || (!autoUpload && files.length > 0)) && (
        <UploadButton onClick={handleUpload} disabled={files.length === 0 || isUploading}>
          {isUploading ? "Uploading..." : (hideUI ? "Start Upload" : "Upload All")}
        </UploadButton>
      )}

      <HiddenInput
        type="file"
        ref={inputRef}
        onChange={handleFileChange}
        multiple
      />

      <PreviewFiles>
        {files.map((file) => (
          <div key={file.name} style={{ marginBottom: "16px", marginLeft: "16px" }}>
            <p>
              <button>{file.name}</button>{" "}
              <button disabled={isUploading} onClick={() => handleRemoveFile(file.name)} style={{ cursor: 'pointer', marginTop: "8px" }}>
                <IoIosCloseCircle size={15} />
              </button>
            </p>
            <UploadProgress progress={progressMap[file.name] || 0}
              state={uploadStates[file.name] || { loaded: 0, total: file.size, filename: file.name, phase: 'preparing' }}
              errors={uploadErrors[file.name]} />
            {fileLinks[file.name] && (
              <>
                {renderMediaPreview(file.name, fileLinks[file.name], file.type)}
                <p>
                  <a href={fileLinks[file.name]} target="_blank" rel="noopener noreferrer">
                    View File
                  </a>
                </p>
              </>
            )}
          </div>
        ))}
      </PreviewFiles>
    </div>
  );
});

// Styled Components
const Wrapper = styled.div`
  border: 1px solid black;
  width: 100%;
  max-width: 600px;
  height: 100px;
`;

const DropZone = styled.div`
  position: fixed;
  width: 90%;
  max-width: 300px;
  background: rgba(240, 248, 255, 0.85);
  border: 2px dashed #4a90e2;
  z-index: 1000;
  display: flex;
  justify-content: center;
  align-items: center;
  font-size: 22px;
  color: #333;
  pointer-events: all;
  transition: all 0.2s ease;

  @media screen and (max-width: 480px) {
    font-size: 16px;
  }
`;

const HiddenInput = styled.input`
  position: absolute;
  opacity: 0;
  width: 0.1px;
  height: 0.1px;
  pointer-events: none;
`;

const UploadButton = styled.button`
  margin-top: 20px;
  user-select: none;
`;

const PreviewFiles = styled.div`
  display: flex;
  flex-wrap: wrap;
`;

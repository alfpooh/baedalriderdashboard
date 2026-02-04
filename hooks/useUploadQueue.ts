import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppSettings,
  SidecarFile,
  StorageClass,
  UploadFile,
  UploadStatus,
} from '../types';
import { GCSService } from '../services/gcsService';

const CHUNK_SIZE = 5 * 1024 * 1024; // 5MB
const LOOP_DELAY = 100;

type NewUploadInput = {
  file: File;
  sidecars?: SidecarFile[];
  id: string;
};

type UseUploadQueueOptions = {
  onAuthError?: () => void;
  onObjectsUpdated?: () => void;
};

const isTokenError = (message?: string) => {
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    lower.includes('token') ||
    lower.includes('invalid') ||
    lower.includes('401') ||
    lower.includes('credentials')
  );
};

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const useUploadQueue = (
  settings: AppSettings,
  options: UseUploadQueueOptions = {}
) => {
  const { onAuthError, onObjectsUpdated } = options;
  const [files, setFiles] = useState<UploadFile[]>([]);

  const filesRef = useRef<UploadFile[]>([]);
  const settingsRef = useRef<AppSettings>(settings);
  const prevTokenRef = useRef(settings.accessToken);
  const processingRef = useRef(false);

  useEffect(() => {
    filesRef.current = files;
  }, [files]);

  useEffect(() => {
    settingsRef.current = settings;

    const prevToken = prevTokenRef.current;
    prevTokenRef.current = settings.accessToken;

    // Auto-resume uploads that were paused due to auth errors when token changes
    if (settings.accessToken && settings.accessToken !== prevToken) {
      setFiles((prev) =>
        prev.map((file) => {
          if (
            file.status === UploadStatus.PAUSED &&
            isTokenError(file.errorMessage)
          ) {
            return {
              ...file,
              status: UploadStatus.PENDING,
              errorMessage: undefined,
            };
          }
          return file;
        })
      );
    }
  }, [settings]);

  const updateFileStatus = useCallback((id: string, updates: Partial<UploadFile>) => {
    setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, ...updates } : f)));
  }, []);

  const enqueue = useCallback((newItems: NewUploadInput[]) => {
    const uploadFiles: UploadFile[] = newItems.map((item) => ({
      id: item.id,
      fileObject: item.file,
      name: item.file.name,
      size: item.file.size,
      type: item.file.type || 'application/octet-stream',
      progress: 0,
      status: UploadStatus.PENDING,
      bytesSent: 0,
      sidecarFiles: item.sidecars,
    }));
    setFiles((prev) => [...prev, ...uploadFiles]);
  }, []);

  const pauseUpload = useCallback(
    (id: string) => updateFileStatus(id, { status: UploadStatus.PAUSED }),
    [updateFileStatus]
  );

  const resumeUpload = useCallback(
    (id: string) => updateFileStatus(id, { status: UploadStatus.PENDING }),
    [updateFileStatus]
  );

  const removeUpload = useCallback((id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  }, []);

  const processUploads = useCallback(async () => {
    if (processingRef.current) return;
    if (!settingsRef.current.bucketName || !settingsRef.current.accessToken) {
      return;
    }

    processingRef.current = true;

    const serviceFactory = () =>
      new GCSService(
        settingsRef.current.accessToken.trim(),
        settingsRef.current.bucketName.trim()
      );

    try {
      while (true) {
        const activeUpload = filesRef.current.find(
          (f) =>
            f.status === UploadStatus.UPLOADING ||
            f.status === UploadStatus.PENDING
        );

        if (!activeUpload) break;

        const service = serviceFactory();

        // Start or resume
        if (activeUpload.status === UploadStatus.PENDING) {
          let sessionUrl = activeUpload.uploadUrl;

          if (sessionUrl) {
            updateFileStatus(activeUpload.id, {
              status: UploadStatus.UPLOADING,
              errorMessage: undefined,
            });
            try {
              const serverOffset = await service.checkUploadStatus(
                sessionUrl,
                activeUpload.size
              );
              updateFileStatus(activeUpload.id, { bytesSent: serverOffset });
              // loop continues to upload branch
            } catch (e: any) {
              if (e.statusCode === 404 || e.statusCode === 410) {
                sessionUrl = undefined;
                updateFileStatus(activeUpload.id, {
                  uploadUrl: undefined,
                  bytesSent: 0,
                });
              } else if (e.statusCode === 401) {
                onAuthError?.();
                updateFileStatus(activeUpload.id, {
                  status: UploadStatus.PAUSED,
                  errorMessage: 'Token invalid. Please update.',
                });
                continue;
              } else {
                updateFileStatus(activeUpload.id, {
                  status: UploadStatus.PAUSED,
                  errorMessage: `Error resuming: ${e.message}`,
                });
                continue;
              }
            }
          }

          if (!sessionUrl) {
            updateFileStatus(activeUpload.id, {
              status: UploadStatus.UPLOADING,
              errorMessage: undefined,
            });
            try {
              const customMetadata = {
                fileId: activeUpload.id,
                originalName: activeUpload.name,
              };

              const url = await service.initiateResumableUpload(
                activeUpload.name,
                activeUpload.size,
                activeUpload.type,
                settingsRef.current.defaultStorageClass || StorageClass.COLDLINE,
                customMetadata
              );

              updateFileStatus(activeUpload.id, {
                uploadUrl: url,
                status: UploadStatus.UPLOADING,
                bytesSent: 0,
              });
            } catch (e: any) {
              let errorMsg = e.message;
              if (e.statusCode === 401 || errorMsg?.includes('Invalid Credentials')) {
                onAuthError?.();
                errorMsg = 'Token expired. Update settings to resume.';
                updateFileStatus(activeUpload.id, {
                  status: UploadStatus.PAUSED,
                  errorMessage: errorMsg,
                });
              } else {
                updateFileStatus(activeUpload.id, {
                  status: UploadStatus.ERROR,
                  errorMessage: errorMsg,
                });
              }
              continue;
            }
          }
        }

        // Upload chunks
        if (
          activeUpload.status === UploadStatus.UPLOADING &&
          activeUpload.uploadUrl
        ) {
          try {
            const start = activeUpload.bytesSent;

            if (start >= activeUpload.size) {
              if (activeUpload.sidecarFiles?.length) {
                try {
                  for (const sidecar of activeUpload.sidecarFiles) {
                    await service.uploadSimple(
                      sidecar.name,
                      sidecar.blob,
                      sidecar.type
                    );
                  }
                } catch (e) {
                  // Non-blocking sidecar error
                  console.warn('Sidecar upload failed', e);
                }
              }

              updateFileStatus(activeUpload.id, {
                status: UploadStatus.COMPLETED,
                progress: 100,
              });
              onObjectsUpdated?.();
              continue;
            }

            const end = Math.min(start + CHUNK_SIZE, activeUpload.size);
            const chunk = activeUpload.fileObject.slice(start, end);

            const startTime = Date.now();
            const { status, bytesReceived } = await service.uploadChunk(
              activeUpload.uploadUrl,
              chunk,
              start,
              activeUpload.size
            );
            const duration = (Date.now() - startTime) / 1000;

            if (status === 308 && bytesReceived !== undefined) {
              const speed = chunk.size / duration;
              updateFileStatus(activeUpload.id, {
                bytesSent: bytesReceived,
                progress: (bytesReceived / activeUpload.size) * 100,
                speed,
              });
            } else if (status === 200 || status === 201) {
              updateFileStatus(activeUpload.id, {
                bytesSent: activeUpload.size,
              });
            } else {
              if (status === 404 || status === 410) {
                updateFileStatus(activeUpload.id, {
                  status: UploadStatus.ERROR,
                  errorMessage: 'Session expired. Restart upload.',
                });
              } else if (status === 401) {
                onAuthError?.();
                updateFileStatus(activeUpload.id, {
                  status: UploadStatus.PAUSED,
                  errorMessage:
                    'Token expired during upload. Update settings to resume.',
                });
              } else {
                throw new Error(`Unexpected status: ${status}`);
              }
            }
          } catch (e: any) {
            if (e.statusCode === 401 || e.message?.includes('Invalid Credentials')) {
              onAuthError?.();
              updateFileStatus(activeUpload.id, {
                status: UploadStatus.PAUSED,
                errorMessage: 'Token expired. Update settings to resume.',
              });
            } else {
              updateFileStatus(activeUpload.id, {
                status: UploadStatus.PAUSED,
                errorMessage: e.message || 'Network error',
              });
            }
          }
        }

        await delay(LOOP_DELAY);

        const stillActive = filesRef.current.some(
          (f) =>
            f.status === UploadStatus.UPLOADING ||
            f.status === UploadStatus.PENDING
        );
        if (!stillActive) break;
      }
    } finally {
      processingRef.current = false;
    }
  }, [onAuthError, onObjectsUpdated, updateFileStatus]);

  useEffect(() => {
    const hasWork = files.some(
      (f) =>
        f.status === UploadStatus.PENDING ||
        f.status === UploadStatus.UPLOADING
    );
    if (hasWork && !processingRef.current) {
      processUploads();
    }
  }, [files, processUploads]);

  return {
    files,
    enqueue,
    pauseUpload,
    resumeUpload,
    removeUpload,
  };
};

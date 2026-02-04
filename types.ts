export enum StorageClass {
  STANDARD = 'STANDARD',
  NEARLINE = 'NEARLINE',
  COLDLINE = 'COLDLINE',
  ARCHIVE = 'ARCHIVE'
}

export enum UploadStatus {
  PENDING = 'PENDING',
  UPLOADING = 'UPLOADING',
  PAUSED = 'PAUSED',
  COMPLETED = 'COMPLETED',
  ERROR = 'ERROR'
}

export interface SidecarFile {
  name: string;
  blob: Blob;
  type: string;
}

export interface UploadFile {
  id: string; // The UUID used for folder structure
  fileObject: File; // Not serializable, handled carefully in runtime
  name: string;
  size: number;
  type: string;
  progress: number;
  status: UploadStatus;
  uploadUrl?: string; // The resumable session URI
  bytesSent: number;
  errorMessage?: string;
  speed?: number; // bytes per second
  
  // Metadata generated locally
  sidecarFiles?: SidecarFile[]; // Thumbnails, JSON summary, etc.
}

export interface GCSObject {
  kind: string;
  id: string;
  selfLink: string;
  name: string;
  bucket: string;
  generation: string;
  contentType: string;
  size: string;
  timeCreated: string;
  updated: string;
  storageClass: string;
  timeStorageClassUpdated: string;
  mediaLink: string;
  metadata?: Record<string, string>;
}

export interface AppSettings {
  projectId: string;
  bucketName: string;
  accessToken: string;
  defaultStorageClass?: StorageClass;
  geminiApiKey?: string;
}

// Helper for saving/loading simpler state from localStorage (excluding File objects)
export interface PersistedUploadState {
  id: string;
  name: string;
  size: number;
  type: string;
  progress: number;
  status: UploadStatus;
  uploadUrl?: string;
  bytesSent: number;
}
import { GCSObject, StorageClass } from '../types';

const BASE_URL = 'https://storage.googleapis.com/storage/v1';
const UPLOAD_BASE_URL = 'https://storage.googleapis.com/upload/storage/v1';

export class GCSService {
  private token: string;
  private bucket: string;

  constructor(token: string, bucket: string) {
    this.token = token;
    this.bucket = bucket;
  }

  private getHeaders(contentType?: string) {
    const headers: HeadersInit = {
      'Authorization': `Bearer ${this.token}`,
    };
    if (contentType) {
      headers['Content-Type'] = contentType;
    }
    return headers;
  }

  private async handleError(response: Response, action: string): Promise<never> {
    let message = `${action} failed (${response.status})`;
    try {
      const data = await response.json();
      if (data.error && data.error.message) {
        // Use the clean message from GCS (e.g., "Invalid Credentials")
        message = data.error.message; 
      }
    } catch (e) {
      // If JSON parsing fails, fall back to text
      const text = await response.text();
      if (text) message = `${message}: ${text}`;
    }
    
    // Attach status code to error object for easier handling in UI
    const error = new Error(message);
    (error as any).statusCode = response.status;
    throw error;
  }

  async checkBucketAccess(): Promise<boolean> {
    try {
      const response = await fetch(`${BASE_URL}/b/${this.bucket}`, {
        headers: this.getHeaders()
      });
      return response.ok;
    } catch (e) {
      return false;
    }
  }

  async createBucket(projectId: string, storageClass: StorageClass = StorageClass.COLDLINE): Promise<void> {
    const url = `${BASE_URL}/b?project=${projectId}`;
    const body = {
        name: this.bucket,
        location: 'US', // Defaulting to US, could be parameterized
        storageClass: storageClass,
        iamConfiguration: {
            uniformBucketLevelAccess: {
                enabled: true
            }
        }
    };

    const response = await fetch(url, {
        method: 'POST',
        headers: this.getHeaders('application/json'),
        body: JSON.stringify(body)
    });

    if (!response.ok) {
        await this.handleError(response, 'Create bucket');
    }
  }

  async listObjects(prefix = ''): Promise<GCSObject[]> {
    const url = new URL(`${BASE_URL}/b/${this.bucket}/o`);
    if (prefix) url.searchParams.append('prefix', prefix);
    
    const response = await fetch(url.toString(), {
      headers: this.getHeaders()
    });

    if (!response.ok) {
        await this.handleError(response, 'List objects');
    }

    const data = await response.json();
    return data.items || [];
  }

  // Simple upload for small files (metadata/thumbnails) - Uses 'media' upload type or multipart
  // We force STANDARD storage class for metadata so it's cheap to access
  async uploadSimple(
    path: string, 
    blob: Blob, 
    contentType: string
  ): Promise<void> {
    const url = `${UPLOAD_BASE_URL}/b/${this.bucket}/o?uploadType=media&name=${encodeURIComponent(path)}`;
    
    // We can't easily set storageClass in a simple 'media' upload without multipart.
    // However, we can patch it afterwards or use multipart.
    // For simplicity/reliability in this env, we upload then patch.
    
    const response = await fetch(url, {
        method: 'POST',
        headers: this.getHeaders(contentType),
        body: blob
    });

    if (!response.ok) {
        await this.handleError(response, 'Upload metadata');
    }

    // Patch to STANDARD storage class immediately
    // Metadata should be hot (Standard) even if main file is Cold/Archive
    await this.updateStorageClass(path, StorageClass.STANDARD);
  }
  
  async updateStorageClass(objectName: string, storageClass: StorageClass): Promise<void> {
      const url = `${BASE_URL}/b/${this.bucket}/o/${encodeURIComponent(objectName)}`;
      const response = await fetch(url, {
          method: 'PATCH',
          headers: this.getHeaders('application/json'),
          body: JSON.stringify({ storageClass })
      });
      // We don't fail hard on this, just best effort
  }


  // Step 1 of Resumable Upload: Initiate
  async initiateResumableUpload(
      fileName: string, 
      fileSize: number, 
      contentType: string, 
      storageClass: StorageClass = StorageClass.COLDLINE,
      metadataMap?: Record<string, string>
  ): Promise<string> {
    // Remove 'name' query param when providing metadata in body to avoid conflicts
    const url = `${UPLOAD_BASE_URL}/b/${this.bucket}/o?uploadType=resumable`;
    
    const metadata = {
      name: fileName,
      storageClass: storageClass,
      metadata: metadataMap
    };

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.token}`,
        'Content-Type': 'application/json',
        'X-Upload-Content-Type': contentType,
        'X-Upload-Content-Length': fileSize.toString()
      },
      body: JSON.stringify(metadata)
    });

    if (!response.ok) {
        await this.handleError(response, 'Initiate upload');
    }

    const location = response.headers.get('Location');
    if (!location) throw new Error('No upload location header received');
    
    return location;
  }

  // Step 2: Upload a chunk
  async uploadChunk(
    sessionUrl: string, 
    chunk: Blob, 
    offset: number, 
    totalSize: number
  ): Promise<{ status: number; bytesReceived?: number }> {
    const chunkSize = chunk.size;
    const end = offset + chunkSize - 1;
    const contentRange = `bytes ${offset}-${end}/${totalSize}`;

    try {
        const response = await fetch(sessionUrl, {
            method: 'PUT',
            headers: {
              'Content-Length': chunkSize.toString(),
              'Content-Range': contentRange
            },
            body: chunk
        });

        // 308 Resume Incomplete means chunk accepted, continue
        // 200/201 means finished
        if (response.status === 308) {
            const range = response.headers.get('Range');
            // Range header format: "0-12345"
            if (range) {
                const parts = range.split('-');
                return { status: 308, bytesReceived: parseInt(parts[1], 10) + 1 };
            }
             // If no Range header but 308, assume this chunk was processed.
             return { status: 308, bytesReceived: offset + chunkSize };
        }
        
        // Handle expiration (404/410) via error handler if strictly needed, 
        // but returning status allows caller to decide logic.
        
        return { status: response.status };
    } catch (e) {
        // Network error probably
        throw e;
    }
  }

  async checkUploadStatus(sessionUrl: string, totalSize: number): Promise<number> {
      const response = await fetch(sessionUrl, {
          method: 'PUT',
          headers: {
              'Content-Range': `bytes */${totalSize}`
          }
      });
      
      if (response.status === 308) {
          const range = response.headers.get('Range');
          if (range) {
              return parseInt(range.split('-')[1], 10) + 1;
          }
          return 0; // Started but no bytes confirmed?
      }
      if (response.status === 200 || response.status === 201) {
          return totalSize;
      }
      
      // Pass through handle error to throw properly typed errors for 404/401/etc
      await this.handleError(response, 'Check upload status');
      return 0;
  }

  async restoreObject(objectId: string): Promise<void> {
    const url = `${BASE_URL}/b/${this.bucket}/o/${encodeURIComponent(objectId)}/rewriteTo/b/${this.bucket}/o/${encodeURIComponent(objectId)}`;
    
    const response = await fetch(url, {
        method: 'POST',
        headers: this.getHeaders('application/json'),
        body: JSON.stringify({
            storageClass: StorageClass.COLDLINE
        })
    });

    if (!response.ok) {
        await this.handleError(response, 'Restore object');
    }
  }

  async downloadFile(objectId: string, fileName: string, onProgress: (loaded: number, total: number) => void): Promise<void> {
    const url = `${BASE_URL}/b/${this.bucket}/o/${encodeURIComponent(objectId)}?alt=media`;
    
    const response = await fetch(url, {
        headers: this.getHeaders()
    });

    if (!response.ok) {
        await this.handleError(response, 'Download file');
    }
    if (!response.body) throw new Error('No body');

    const contentLength = response.headers.get('Content-Length');
    const total = contentLength ? parseInt(contentLength, 10) : 0;
    
    const reader = response.body.getReader();
    let receivedLength = 0;
    const chunks = [];

    while(true) {
        const {done, value} = await reader.read();
        if (done) break;
        chunks.push(value);
        receivedLength += value.length;
        if (total > 0) {
            onProgress(receivedLength, total);
        }
    }

    const blob = new Blob(chunks);
    const downloadUrl = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = downloadUrl;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(downloadUrl);
  }
}
import Dexie, { Table } from 'dexie';

export interface MediaFileDB {
  id?: number; // Auto-increment Primary Key
  uuid: string;
  fileName: string;
  fileSize: number;
  duration: number;
  type: 'image' | 'video' | 'other';
  thumbnailData: string; // Base64 String
  uploadedAt: Date;
  fileBlob: Blob; // Required to restore the actual File object for uploading later
}

export class LifeLogDB extends Dexie {
  mediaFiles!: Table<MediaFileDB>;

  constructor() {
    super('LifeLogDB');
    // Schema definition
    // Version 2: Bumped to ensure schema update (id -> ++id) if v1 already exists
    (this as any).version(2).stores({
      mediaFiles: '++id, uuid, type, uploadedAt' 
    });
  }
}

export const db = new LifeLogDB();
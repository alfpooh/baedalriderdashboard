import React, { useState, useEffect, useCallback } from 'react';
import { useDropzone, FileRejection } from 'react-dropzone';
import { v4 as uuidv4 } from 'uuid';
import { db, MediaFileDB } from '../db';
import { Card, CardContent } from './ui/card';
import { Button } from './ui/button';
import { 
    Upload, 
    Trash2, 
    FileVideo, 
    Check, 
    Loader2, 
    Image as ImageIcon,
    Database,
    FileText,
    Sparkles
} from 'lucide-react';
import { cn } from '../lib/utils';
import { SidecarFile, AppSettings } from '../types';
import { GoogleGenAI } from "@google/genai";

// UI Interface extends DB Interface
interface MediaFile extends MediaFileDB {
  file?: File; // Constructed from fileBlob after loading from DB
  sidecars?: SidecarFile[];
}

interface Props {
  onFilesReady: (files: { file: File, sidecars?: SidecarFile[], id: string }[]) => void;
  settings: AppSettings;
}

const formatDuration = (seconds?: number) => {
  if (!seconds) return '';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}m ${s}s`;
};

export const SmartGalleryUploader: React.FC<Props> = ({ onFilesReady, settings }) => {
  const [mediaList, setMediaList] = useState<MediaFile[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [isProcessing, setIsProcessing] = useState(false);

  // 1. [Load] Load data from DB on mount
  useEffect(() => {
    const loadFromDB = async () => {
      try {
        const storedFiles = await db.mediaFiles.orderBy('id').reverse().toArray();
        
        // Map DB objects to UI objects (Reconstruct File object from Blob)
        const mappedFiles: MediaFile[] = storedFiles.map(item => ({
            ...item,
            file: new File([item.fileBlob], item.fileName, { type: item.fileBlob.type })
        }));

        setMediaList(mappedFiles);
      } catch (error) {
        console.error("DB Load Failed:", error);
      }
    };
    loadFromDB();
  }, []);

  // Helper: Resize Image to 320px width
  const createThumbnail = (source: CanvasImageSource, originalWidth: number, originalHeight: number): Promise<string> => {
      return new Promise((resolve) => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(320 / originalWidth, 320 / originalHeight, 1);
        canvas.width = originalWidth * scale;
        canvas.height = originalHeight * scale;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve('');
        
        ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      });
  };

  const dataURLtoBlob = async (dataurl: string) => {
      const res = await fetch(dataurl);
      return await res.blob();
  };

  // 2. [Process] Generate Thumbnail & Meta Data
  const processFile = async (file: File): Promise<{dbItem: MediaFileDB, sidecars: SidecarFile[]}> => {
    const fileId = uuidv4();
    const sidecars: SidecarFile[] = [];
    const isVideo = file.type.startsWith('video');
    const isImage = file.type.startsWith('image');
    const isText = file.type === 'text/plain' || file.name.endsWith('.md') || file.name.endsWith('.json');

    // Default DB Item
    const dbItem: MediaFileDB = {
        uuid: fileId,
        fileName: file.name,
        fileSize: file.size,
        duration: 0,
        type: isVideo ? 'video' : isImage ? 'image' : 'other',
        thumbnailData: '',
        uploadedAt: new Date(),
        fileBlob: file 
    };

    try {
        if (isVideo) {
            // Video Processing: 3 Thumbnails (Start, Middle, End)
            const video = document.createElement('video');
            video.src = URL.createObjectURL(file);
            video.muted = true;
            video.playsInline = true;
            video.preload = 'metadata';

            await new Promise((resolve, reject) => {
                video.onloadedmetadata = () => resolve(true);
                video.onerror = () => reject(new Error("Video load failed"));
            });

            if (video.duration > 300) {
                 window.URL.revokeObjectURL(video.src);
                 throw new Error("Video exceeds 5 minutes limit.");
            }

            dbItem.duration = video.duration;
            const timestamps = [0, video.duration / 2, video.duration];
            
            for (let i = 0; i < timestamps.length; i++) {
                video.currentTime = timestamps[i];
                await new Promise(r => { video.onseeked = r; });
                
                const thumbDataUrl = await createThumbnail(video, video.videoWidth, video.videoHeight);
                const thumbBlob = await dataURLtoBlob(thumbDataUrl);
                
                // 1st thumb is main display thumb
                if (i === 0) dbItem.thumbnailData = thumbDataUrl;

                sidecars.push({
                    name: `metadata/${fileId}/thumb_${i}.jpg`,
                    blob: thumbBlob,
                    type: 'image/jpeg'
                });
            }
            window.URL.revokeObjectURL(video.src);

        } else if (isImage) {
            // Image Processing: 1 Thumbnail (320px)
            const bmp = await createImageBitmap(file);
            const thumbDataUrl = await createThumbnail(bmp, bmp.width, bmp.height);
            dbItem.thumbnailData = thumbDataUrl;
            
            const thumbBlob = await dataURLtoBlob(thumbDataUrl);
            sidecars.push({
                name: `metadata/${fileId}/thumb_0.jpg`,
                blob: thumbBlob,
                type: 'image/jpeg'
            });
            bmp.close();

        } else if (isText) {
            // Text Processing: Summarize
            const textContent = await file.text();
            
            // Generate Summary if API Key exists
            let summary = textContent.slice(0, 200) + '...'; // Default fallback
            
            if (settings.geminiApiKey) {
                try {
                    const ai = new GoogleGenAI({ apiKey: settings.geminiApiKey });
                    // Use model recommended for basic text tasks
                    const response = await ai.models.generateContent({
                        model: 'gemini-3-flash-preview',
                        contents: `Summarize this text in 2 sentences: ${textContent.slice(0, 5000)}`
                    });
                    summary = response.text || summary;
                } catch (e) {
                    console.error("Gemini Summary Failed", e);
                }
            }

            // Create a sidecar JSON for the summary
            const summaryBlob = new Blob([JSON.stringify({ summary })], { type: 'application/json' });
            sidecars.push({
                name: `metadata/${fileId}/summary.json`,
                blob: summaryBlob,
                type: 'application/json'
            });
        }

        return { dbItem, sidecars };

    } catch (e) {
        throw e;
    }
  };

  // 3. [Add] Drop Handler
  const onDrop = useCallback(async (acceptedFiles: File[], fileRejections: FileRejection[]) => {
    setIsProcessing(true);
    const errors: string[] = [];

    for (const file of acceptedFiles) {
      try {
        console.log(`Processing: ${file.name}...`);
        // Process
        const { dbItem, sidecars } = await processFile(file);
        
        // Save to DB
        const id = await db.mediaFiles.add(dbItem);
        
        // Update UI State
        // Note: Sidecars are not stored in Dexie to save space, but generated on the fly or kept in memory for this session
        // For robustness, we could store them in a separate table, but for this scope, we attach them to the in-memory object
        const newItem: MediaFile = { 
            ...dbItem, 
            id: Number(id), 
            file: file,
            sidecars: sidecars
        };
        
        setMediaList((prev) => [newItem, ...prev]);
        
        // Auto-select new item
        setSelectedIds(prev => new Set(prev).add(Number(id)));

      } catch (error: any) {
        console.error("Error processing file:", error);
        errors.push(`${file.name}: ${error.message}`);
      }
    }

    if (errors.length > 0) {
        alert(`Failed to process some files:\n${errors.join('\n')}`);
    }
    
    // Handle specific dropzone rejections
    if (fileRejections.length > 0) {
        alert(`Invalid files dropped (Wrong type or errors).`);
    }

    setIsProcessing(false);
  }, [settings.geminiApiKey]);

  const removeFile = async (id: number) => {
    try {
        await db.mediaFiles.delete(id);
        setMediaList((prev) => prev.filter((f) => f.id !== id));
        setSelectedIds((prev) => {
            const next = new Set(prev);
            next.delete(id);
            return next;
        });
    } catch (e) {
        console.error("Failed to delete from DB", e);
    }
  };

  const toggleSelection = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleUploadSelected = async () => {
    const selectedFiles = mediaList.filter((f) => f.id !== undefined && selectedIds.has(f.id));
    if (selectedFiles.length === 0) return;

    // Map to Upload structure
    const uploadPayload = selectedFiles.map(f => ({
        file: f.file!,
        sidecars: f.sidecars,
        id: f.uuid // Use the UUID for folder structure
    })).filter(item => item.file !== undefined);

    onFilesReady(uploadPayload);

    // Remove from Staging DB after sending to Upload Queue
    const idsToRemove = selectedFiles.map(f => f.id as number);
    await db.mediaFiles.bulkDelete(idsToRemove);

    setMediaList((prev) => prev.filter((f) => f.id !== undefined && !selectedIds.has(f.id)));
    setSelectedIds(new Set());
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'image/*': [],
      'video/*': ['.mp4', '.mov', '.webm', '.mkv'],
      'text/*': ['.txt', '.md', '.json', '.csv']
    },
  });

  return (
    <Card className="bg-slate-900 border-slate-800 shadow-lg mb-8">
      <CardContent className="p-6">
        <header className="mb-6 flex justify-between items-start">
            <div>
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                <Database className="w-6 h-6 text-blue-500" />
                Vault Staging Area
                </h2>
                <p className="text-slate-400 text-sm mt-1">
                Local processing. AI Summaries & Smart Thumbnails.
                </p>
            </div>
            <div className="flex flex-col items-end gap-1">
                {mediaList.length > 0 && (
                    <div className="text-[10px] bg-slate-950 text-slate-500 px-2 py-1 rounded border border-slate-800 flex items-center gap-1">
                        <Database className="w-3 h-3" />
                        IndexedDB Active
                    </div>
                )}
                 {settings.geminiApiKey && (
                    <div className="text-[10px] bg-purple-950/30 text-purple-400 px-2 py-1 rounded border border-purple-900 flex items-center gap-1">
                        <Sparkles className="w-3 h-3" />
                        AI Summaries On
                    </div>
                )}
            </div>
        </header>

        {/* Upload Area */}
        <div
            {...getRootProps()}
            className={cn(
                "relative border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all duration-300",
                isDragActive 
                    ? 'border-blue-500 bg-blue-900/20 scale-[1.01]' 
                    : 'border-slate-800 bg-slate-900/50 hover:border-slate-700 hover:bg-slate-800'
            )}
        >
            <input {...getInputProps()} />
            
            <div className="flex flex-col items-center justify-center space-y-4">
            <div className={cn(
                "p-4 rounded-full transition-colors",
                isDragActive ? 'bg-blue-500/20 text-blue-400' : 'bg-slate-800 text-slate-500'
            )}>
                <Upload className="w-8 h-8" />
            </div>
            <div>
                <p className="text-lg font-medium text-slate-300">
                {isDragActive ? 'Drop files now...' : 'Drag & drop photos, videos or docs'}
                </p>
                <p className="text-sm text-slate-500 mt-1">
                Auto-generates thumbnails & summaries. Max video length: 5 mins.
                </p>
            </div>
            {isProcessing && (
                <div className="absolute inset-0 bg-slate-900/90 flex items-center justify-center rounded-xl z-10 backdrop-blur-sm">
                <div className="flex items-center space-x-3 text-blue-400 font-semibold bg-slate-800 px-6 py-4 rounded-lg shadow-xl border border-slate-700">
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Processing & AI Summarizing...</span>
                </div>
                </div>
            )}
            </div>
        </div>

        {/* Gallery Grid */}
        {mediaList.length > 0 && (
            <div className="mt-8 animate-fade-in">
            <h3 className="text-sm font-medium text-slate-400 uppercase mb-4 flex items-center justify-between h-10">
                <div className="flex items-center gap-4">
                <span>Staging Area</span>
                <span className="text-xs font-normal bg-slate-800 px-2 py-1 rounded text-slate-500">{mediaList.length} items</span>
                </div>
                {selectedIds.size > 0 && (
                <Button
                    onClick={handleUploadSelected}
                    className="bg-blue-600 hover:bg-blue-500 text-white rounded-full shadow-lg shadow-blue-500/20 animate-fade-in gap-2 h-8 text-xs"
                >
                    <Upload className="w-3.5 h-3.5" />
                    Upload {selectedIds.size} Selected
                </Button>
                )}
            </h3>

            <div className="max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {mediaList.map((item) => {
                    if (item.id === undefined) return null;
                    const isSelected = selectedIds.has(item.id);
                    return (
                    <div 
                        key={item.uuid || item.id} 
                        onClick={() => toggleSelection(item.id!)}
                        className={cn(
                            "group relative aspect-square bg-slate-800 rounded-lg overflow-hidden shadow-md border transition-all cursor-pointer select-none",
                            isSelected 
                                ? 'border-blue-500 ring-2 ring-blue-500/50 scale-[0.98]' 
                                : 'border-slate-800 hover:border-slate-700 hover:scale-[1.01]'
                        )}
                    >
                        {/* Selection Checkmark */}
                        <div className={cn(
                            "absolute top-2 left-2 z-20 rounded-full w-5 h-5 flex items-center justify-center transition-all",
                            isSelected ? 'bg-blue-500 text-white shadow-lg shadow-blue-500/30' : 'bg-black/40 border border-white/30 text-transparent'
                        )}>
                             <Check className="w-3 h-3" strokeWidth={3} />
                        </div>

                        {/* Thumbnail (Base64) or Icon */}
                        {item.type === 'video' || item.type === 'image' ? (
                            item.thumbnailData ? (
                                <img
                                src={item.thumbnailData}
                                alt={item.fileName}
                                className={cn(
                                    "w-full h-full object-cover transition-opacity",
                                    isSelected ? 'opacity-100' : 'opacity-80 group-hover:opacity-100'
                                )}
                                />
                            ) : null
                        ) : (
                            // Document Icon
                            <div className="w-full h-full flex flex-col items-center justify-center bg-slate-800 text-slate-500 p-4">
                                 <FileText className="w-10 h-10 mb-2" />
                                 {settings.geminiApiKey && <Sparkles className="w-3 h-3 text-purple-400 absolute top-2 right-8" />}
                            </div>
                        )}

                        {/* Video Indicator */}
                        {item.type === 'video' && (
                        <>
                            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                            <div className="w-10 h-10 bg-black/40 backdrop-blur-sm rounded-full flex items-center justify-center pl-1 shadow-lg border border-white/10 group-hover:scale-110 transition-transform">
                                <FileVideo className="w-5 h-5 text-white" />
                            </div>
                            </div>
                            <div className="absolute bottom-2 right-2 bg-black/70 backdrop-blur-md text-white text-[10px] px-1.5 py-0.5 rounded font-medium flex items-center gap-1 border border-white/10">
                            {formatDuration(item.duration)}
                            </div>
                        </>
                        )}

                        {/* Delete Button */}
                        <Button
                            variant="destructive"
                            size="icon"
                            onClick={(e) => {
                                e.stopPropagation();
                                removeFile(item.id!);
                            }}
                            className="absolute top-2 right-2 z-30 h-6 w-6 rounded-md opacity-0 group-hover:opacity-100 transition-all transform scale-90 group-hover:scale-100 shadow-lg"
                            title="Remove"
                        >
                            <Trash2 className="w-3 h-3" />
                        </Button>

                        {/* Info Overlay */}
                        <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-slate-900 via-slate-900/80 to-transparent p-3 pt-8 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                        <p className="text-white text-xs truncate font-medium">{item.fileName}</p>
                        <p className="text-slate-400 text-[10px] mt-0.5">{(item.fileSize / 1024 / 1024).toFixed(1)} MB</p>
                        </div>
                    </div>
                    );
                })}
                </div>
            </div>
            </div>
        )}
      </CardContent>
    </Card>
  );
};
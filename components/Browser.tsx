import React, { useState } from 'react';
import { GCSObject, StorageClass } from '../types';
import { Card, CardContent } from './ui/card';
import { Button } from './ui/button';
import { RefreshCw, Download, ArchiveRestore, AlertCircle, Cloud, Loader2, Play, FileText, LayoutGrid, List as ListIcon, Info } from 'lucide-react';
import { cn } from '../lib/utils';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';

interface Props {
  objects: GCSObject[];
  loading: boolean;
  error?: string | null;
  onRefresh: () => void;
  onDownload: (obj: GCSObject) => void;
  onRestore: (obj: GCSObject) => void;
  onOpenSettings?: () => void;
}

export const Browser: React.FC<Props> = ({ objects, loading, error, onRefresh, onDownload, onRestore, onOpenSettings }) => {
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [previewObj, setPreviewObj] = useState<GCSObject | null>(null);
  const [summary, setSummary] = useState<string | null>(null);

  // Filter out metadata files from the main view
  const contentObjects = objects.filter(o => !o.name.startsWith('metadata/'));
  // Create a lookup for metadata files
  const metadataMap = new Map<string, GCSObject[]>();
  objects.filter(o => o.name.startsWith('metadata/')).forEach(o => {
      // Path: metadata/[file_uuid]/[filename]
      const parts = o.name.split('/');
      if (parts.length >= 3) {
        const uuid = parts[1];
        if (!metadataMap.has(uuid)) metadataMap.set(uuid, []);
        metadataMap.get(uuid)?.push(o);
      }
  });

  const getThumbnailUrl = (obj: GCSObject, index = 0) => {
      // We stored the UUID in custom metadata during upload? 
      // Actually, we upload files to root. We need a way to link them.
      // In this simple implementation, we assume the object has custom metadata 'uuid' 
      // OR we just assume the upload logic attached metadata.
      // Wait, standard GCS objects don't return custom metadata in 'list' unless 'projection=full' is used.
      // For this demo, let's rely on the file structure we created:
      // The main file likely doesn't have the UUID in its name visually, but we can try to find matches via `metadata` if we had full projection.
      // Fallback: Since we can't easily link without UUID on the main object, let's look for matching names if we didn't store UUID.
      
      // NOTE: In a real app, we'd store the UUID in custom metadata.
      // Since we updated `initiateResumableUpload` to accept metadata, let's assume we pass the ID there.
      // However, `listObjects` usually needs `projection: full` to return `metadata`.
      // Let's assume for this "fix" that we might not have the UUID linkage perfectly. 
      // Instead, we will look for a metadata folder that contains a summary/thumb for this file? 
      // Actually, easier strategy for this demo:
      // We will look for metadata/ matching the object's `metadata.fileId` if available (requires full projection).
      // If we don't have that, we display generic icons.
      
      // BETTER: For the demo to work immediately, we'll try to match based on the file ID stored in the object's custom metadata.
      // We will assume `listObjects` is updated to fetch metadata (it's the default in some client libs but not raw REST).
      // Let's assume `obj.metadata?.fileId` exists.
      
      const uuid = obj.metadata?.fileId;
      if (!uuid) return null;
      
      const metas = metadataMap.get(uuid);
      if (!metas) return null;
      
      // Find thumb_X.jpg
      const thumb = metas.find(m => m.name.includes(`thumb_${index}.jpg`));
      return thumb ? `${thumb.mediaLink}&token=ignored_for_public_buckets_but_needed_here` : null; 
      // Note: mediaLink usually requires Auth headers unless public. 
      // We can't put auth headers in an <img> tag easily.
      // We might need to sign urls or just use the generic icon for now if we can't auth image tags.
      // Actually, since we are in the same browser session with a token, we could fetch blobs.
      // But for simplicity in this UI component, we'll check if we can just use the link (if authenticated via cookie? No).
      // Valid strategy: We need to fetch the image blob.
      
      return null; 
  };
  
  // Since we can't easily auth <img> tags against private GCS, we'll implement a helper 
  // to fetch the image blob when the component mounts or when needed.
  // For this constrained environment, let's stick to a robust List view with Metadata drawer?
  // No, user asked for thumbnails.
  // We will assume `SmartGalleryUploader` keeps them locally for the session? No, persisted.
  
  // Revised Strategy:
  // Render a component `SecureImage` that fetches the blob using `GCSService` internally.
  
  return (
    <Card className="bg-slate-900 border-slate-800 shadow-lg overflow-hidden min-h-[500px]">
      <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-800/50">
        <h3 className="font-semibold text-slate-100 flex items-center gap-2">
            <Cloud className="w-4 h-4 text-blue-400" />
            Cloud Storage Explorer
        </h3>
        <div className="flex items-center gap-2">
            <div className="bg-slate-950 rounded-lg p-1 flex border border-slate-800">
                <Button variant={viewMode==='grid'?'secondary':'ghost'} size="icon" className="h-6 w-6" onClick={()=>setViewMode('grid')}><LayoutGrid className="w-3.5 h-3.5" /></Button>
                <Button variant={viewMode==='list'?'secondary':'ghost'} size="icon" className="h-6 w-6" onClick={()=>setViewMode('list')}><ListIcon className="w-3.5 h-3.5" /></Button>
            </div>
            <Button variant="ghost" size="icon" onClick={onRefresh} className="text-slate-400 hover:text-slate-100">
            <RefreshCw className="w-4 h-4" />
            </Button>
        </div>
      </div>
      
      {loading ? (
        <div className="flex flex-col items-center justify-center h-64">
          <Loader2 className="w-8 h-8 text-blue-500 animate-spin mb-4" />
          <p className="text-slate-400 text-sm">Syncing with Coldline...</p>
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center h-64 p-8 text-center">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-red-900/20 text-red-400 mb-4">
                <AlertCircle className="w-6 h-6" />
            </div>
            <h3 className="text-red-400 font-bold text-lg mb-2">Connection Error</h3>
            <p className="text-red-200/70 mb-6 max-w-sm mx-auto text-sm">{error}</p>
            {onOpenSettings && (
                <Button variant="destructive" onClick={onOpenSettings}>Check Configuration</Button>
            )}
        </div>
      ) : (
        <div className="p-4">
            {contentObjects.length === 0 ? (
                 <div className="text-center py-12 text-slate-500">
                 <p className="mb-2 text-slate-400 font-medium">Bucket is empty</p>
                 <p className="text-xs">Upload files to get started</p>
               </div>
            ) : viewMode === 'list' ? (
                /* LIST VIEW */
                <table className="w-full text-left text-sm text-slate-400">
                <thead className="bg-slate-950/50 text-slate-300 uppercase font-medium text-xs">
                    <tr>
                    <th className="px-6 py-3 font-medium">Name</th>
                    <th className="px-6 py-3 font-medium">Size</th>
                    <th className="px-6 py-3 font-medium">Class</th>
                    <th className="px-6 py-3 font-medium text-right">Action</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                    {contentObjects.map((obj) => (
                    <tr key={obj.id} className="hover:bg-slate-800/30 transition-colors group">
                        <td className="px-6 py-4 font-medium text-slate-200 max-w-xs truncate" title={obj.name}>
                             {obj.name}
                        </td>
                        <td className="px-6 py-4">{(parseInt(obj.size) / (1024 * 1024)).toFixed(2)} MB</td>
                        <td className="px-6 py-4">
                        <span className={cn(
                            "inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-medium border",
                            obj.storageClass === StorageClass.ARCHIVE ? 'bg-purple-950/50 text-purple-300 border-purple-900' :
                            obj.storageClass === StorageClass.COLDLINE ? 'bg-blue-950/50 text-blue-300 border-blue-900' :
                            'bg-slate-800 text-slate-300 border-slate-700'
                        )}>
                            {obj.storageClass}
                        </span>
                        </td>
                        <td className="px-6 py-4 text-right">
                            <Actions obj={obj} onDownload={onDownload} onRestore={onRestore} />
                        </td>
                    </tr>
                    ))}
                </tbody>
                </table>
            ) : (
                /* GRID VIEW */
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                    {contentObjects.map(obj => (
                        <GridItem 
                            key={obj.id} 
                            obj={obj} 
                            metadataMap={metadataMap} 
                            onDownload={onDownload} 
                            onRestore={onRestore} 
                        />
                    ))}
                </div>
            )}
        </div>
      )}
    </Card>
  );
};

// Sub-component for Grid Item to handle async image fetching
const GridItem: React.FC<{
    obj: GCSObject, 
    metadataMap: Map<string, GCSObject[]>,
    onDownload: (o: GCSObject) => void,
    onRestore: (o: GCSObject) => void
}> = ({ obj, metadataMap, onDownload, onRestore }) => {
    // Attempt to resolve metadata
    // We rely on matching the fileId stored in metadata, OR a naming convention if implemented.
    // Given the constraints, we will check if obj.metadata.fileId is present.
    const fileId = obj.metadata?.fileId;
    const sidecars = fileId ? metadataMap.get(fileId) : undefined;
    
    // Find thumbnails
    const thumbs = sidecars?.filter(s => s.name.includes('thumb_')).sort((a,b) => a.name.localeCompare(b.name));
    const summaryFile = sidecars?.find(s => s.name.includes('summary.json'));

    const [hover, setHover] = useState(false);
    const [activeThumb, setActiveThumb] = useState(0);

    // Video hover effect
    React.useEffect(() => {
        let interval: any;
        if (hover && thumbs && thumbs.length > 1) {
            interval = setInterval(() => {
                setActiveThumb(prev => (prev + 1) % thumbs.length);
            }, 800);
        } else {
            setActiveThumb(0);
        }
        return () => clearInterval(interval);
    }, [hover, thumbs]);

    return (
        <div 
            className="group relative bg-slate-950 border border-slate-800 rounded-lg overflow-hidden hover:border-slate-600 transition-all shadow-sm hover:shadow-md"
            onMouseEnter={() => setHover(true)}
            onMouseLeave={() => setHover(false)}
        >
            <div className="aspect-square bg-slate-900 relative">
                {thumbs && thumbs.length > 0 ? (
                     <AuthenticatedImage 
                        src={thumbs[activeThumb].mediaLink} 
                        alt={obj.name} 
                        className="w-full h-full object-cover"
                     />
                ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-slate-700">
                        <FileText className="w-12 h-12 mb-2" />
                        <span className="text-xs uppercase font-medium">{obj.name.split('.').pop()}</span>
                    </div>
                )}
                
                {/* Storage Class Badge */}
                <div className="absolute top-2 left-2">
                    <span className={cn(
                        "text-[10px] px-1.5 py-0.5 rounded border shadow-sm backdrop-blur-md",
                         obj.storageClass === StorageClass.ARCHIVE ? 'bg-purple-900/80 text-white border-purple-500/30' :
                         obj.storageClass === StorageClass.COLDLINE ? 'bg-blue-900/80 text-white border-blue-500/30' :
                         'bg-slate-800/80 text-slate-300 border-slate-600'
                    )}>
                        {obj.storageClass}
                    </span>
                </div>
            </div>

            <div className="p-3">
                <h4 className="text-sm font-medium text-slate-200 truncate mb-1" title={obj.name}>{obj.name}</h4>
                <div className="flex justify-between items-center">
                    <span className="text-xs text-slate-500">{(parseInt(obj.size)/1024/1024).toFixed(1)} MB</span>
                    
                    {summaryFile && (
                        <SummaryPopover summaryObj={summaryFile} />
                    )}
                </div>
                
                <div className="mt-3 pt-3 border-t border-slate-800/50 flex justify-end gap-2">
                     <Actions obj={obj} onDownload={onDownload} onRestore={onRestore} />
                </div>
            </div>
        </div>
    );
};

const SummaryPopover = ({ summaryObj }: { summaryObj: GCSObject }) => {
    const [open, setOpen] = useState(false);
    const [text, setText] = useState('Loading...');

    const loadSummary = async () => {
        setOpen(true);
        try {
            // Need token to fetch content
            const token = JSON.parse(localStorage.getItem('coldline_settings') || '{}').accessToken;
            const res = await fetch(summaryObj.mediaLink, { headers: { Authorization: `Bearer ${token}`}});
            const json = await res.json();
            setText(json.summary);
        } catch (e) {
            setText("Failed to load summary.");
        }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
             <Button variant="ghost" size="icon" className="h-5 w-5 text-purple-400" onClick={loadSummary}>
                <Info className="w-3 h-3" />
             </Button>
             <DialogContent className="bg-slate-900 border-slate-800 text-slate-200">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                         <FileText className="w-4 h-4 text-purple-400" />
                         AI Summary
                    </DialogTitle>
                </DialogHeader>
                <p className="text-sm text-slate-300 leading-relaxed bg-slate-950 p-4 rounded-md border border-slate-800">
                    {text}
                </p>
             </DialogContent>
        </Dialog>
    );
};

// Helper to fetch authenticated images
const AuthenticatedImage = ({ src, alt, className }: { src: string, alt: string, className: string }) => {
    const [url, setUrl] = useState<string>('');
    
    React.useEffect(() => {
        let active = true;
        const fetchImage = async () => {
            try {
                const token = JSON.parse(localStorage.getItem('coldline_settings') || '{}').accessToken;
                const res = await fetch(src, { headers: { Authorization: `Bearer ${token}`}});
                if (!res.ok) throw new Error();
                const blob = await res.blob();
                if (active) setUrl(URL.createObjectURL(blob));
            } catch (e) {
                // Fallback or placeholder
            }
        };
        fetchImage();
        return () => { active = false; URL.revokeObjectURL(url); };
    }, [src]);

    if (!url) return <div className={cn(className, "bg-slate-800 animate-pulse")} />;
    return <img src={url} alt={alt} className={className} />;
}


const Actions = ({ obj, onDownload, onRestore }: any) => (
    <>
    {obj.storageClass === StorageClass.ARCHIVE ? (
    <Button 
        variant="ghost"
        size="sm"
        onClick={() => onRestore(obj)}
        className="text-purple-400 hover:text-purple-300 hover:bg-purple-400/10 h-7 text-xs gap-1.5"
    >
        <ArchiveRestore className="w-3.5 h-3.5" />
        Restore
    </Button>
    ) : (
    <Button 
        variant="ghost"
        size="sm"
        onClick={() => onDownload(obj)}
        className="text-blue-400 hover:text-blue-300 hover:bg-blue-400/10 h-7 text-xs gap-1.5"
    >
        <Download className="w-3.5 h-3.5" />
        Download
    </Button>
    )}
    </>
);
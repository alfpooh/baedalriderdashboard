import React from 'react';
import { UploadFile, UploadStatus } from '../types';
import { Card, CardContent } from './ui/card';
import { Button } from './ui/button';
import { Progress } from './ui/progress';
import { Pause, Play, X, UploadCloud, AlertCircle } from 'lucide-react';
import { cn } from '../lib/utils';

interface Props {
  files: UploadFile[];
  onPause: (id: string) => void;
  onResume: (id: string) => void;
  onRemove: (id: string) => void;
}

export const UploadQueue: React.FC<Props> = ({ files, onPause, onResume, onRemove }) => {
  if (files.length === 0) {
    return (
      <Card className="bg-slate-900/50 border-slate-800 border-dashed">
        <CardContent className="flex flex-col items-center justify-center h-48 text-slate-500">
            <UploadCloud className="w-12 h-12 mb-4 opacity-20" />
            <p className="text-sm">No active uploads</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      {files.map((file) => (
        <Card key={file.id} className="bg-slate-800 border-slate-700 overflow-hidden">
          <CardContent className="p-4">
            <div className="flex justify-between items-start mb-3">
              <div className="overflow-hidden mr-4">
                <h4 className="font-medium text-slate-100 truncate text-sm" title={file.name}>{file.name}</h4>
                <div className="flex items-center gap-2 mt-1">
                    <p className="text-xs text-slate-400">
                    {(file.size / (1024 * 1024)).toFixed(2)} MB
                    </p>
                    <span className="text-slate-600 text-[10px]">•</span>
                    <p className={cn("text-xs font-medium uppercase", 
                        file.status === UploadStatus.COMPLETED ? "text-green-400" :
                        file.status === UploadStatus.ERROR ? "text-red-400" :
                        file.status === UploadStatus.PAUSED ? "text-yellow-400" : "text-blue-400"
                    )}>
                        {file.status}
                    </p>
                    {file.status === UploadStatus.UPLOADING && file.speed && (
                        <>
                            <span className="text-slate-600 text-[10px]">•</span>
                            <p className="text-xs text-slate-400">{(file.speed / 1024 / 1024).toFixed(1)} MB/s</p>
                        </>
                    )}
                </div>
              </div>
              
              <div className="flex gap-1 shrink-0">
                {file.status === UploadStatus.UPLOADING && (
                  <Button variant="ghost" size="icon" onClick={() => onPause(file.id)} className="h-8 w-8 text-yellow-400 hover:text-yellow-300 hover:bg-yellow-400/10">
                    <Pause className="w-4 h-4" />
                  </Button>
                )}
                {(file.status === UploadStatus.PAUSED || file.status === UploadStatus.ERROR) && (
                  <Button variant="ghost" size="icon" onClick={() => onResume(file.id)} className="h-8 w-8 text-green-400 hover:text-green-300 hover:bg-green-400/10">
                    <Play className="w-4 h-4" />
                  </Button>
                )}
                <Button variant="ghost" size="icon" onClick={() => onRemove(file.id)} className="h-8 w-8 text-red-400 hover:text-red-300 hover:bg-red-400/10">
                  <X className="w-4 h-4" />
                </Button>
              </div>
            </div>
            
            <div className="relative">
                <Progress 
                    value={file.progress} 
                    className={cn("h-1.5 bg-slate-700", 
                        file.status === UploadStatus.ERROR ? "bg-red-900/30" : ""
                    )}
                />
                 {/* Shimmer effect overlay for uploading state */}
                {file.status === UploadStatus.UPLOADING && (
                    <div className="absolute inset-0 w-full h-full overflow-hidden rounded-full pointer-events-none">
                        <div className="absolute inset-0 bg-white/10 w-1/2 h-full skew-x-[-20deg] animate-[shimmer_1.5s_infinite] -translate-x-full"></div>
                    </div>
                )}
            </div>

            {file.errorMessage && (
              <div className="flex items-center gap-1.5 mt-2 text-red-400">
                  <AlertCircle className="w-3 h-3" />
                  <p className="text-xs">{file.errorMessage}</p>
              </div>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
};
import React, { useState, useEffect } from 'react';
import { AppSettings, StorageClass } from '../types';
import { GCSService } from '../services/gcsService';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';
import { Button } from './ui/button';
import { Textarea } from './ui/textarea';
import { Settings, HelpCircle, AlertCircle, Check, Loader2, ExternalLink, Sparkles } from 'lucide-react';
import { cn } from '../lib/utils';

interface Props {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (settings: AppSettings) => void;
  initialSettings: AppSettings;
}

export const SettingsDialog: React.FC<Props> = ({ isOpen, onOpenChange, onSave, initialSettings }) => {
  const [projectId, setProjectId] = useState(initialSettings.projectId || '');
  const [bucket, setBucket] = useState(initialSettings.bucketName);
  const [token, setToken] = useState(initialSettings.accessToken);
  const [geminiKey, setGeminiKey] = useState(initialSettings.geminiApiKey || '');
  const [storageClass, setStorageClass] = useState<StorageClass>(initialSettings.defaultStorageClass || StorageClass.COLDLINE);
  
  const [showHelp, setShowHelp] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [createMsg, setCreateMsg] = useState<{type: 'success' | 'error', text: string} | null>(null);

  // Reset state when dialog opens
  useEffect(() => {
    if (isOpen) {
        setProjectId(initialSettings.projectId || '');
        setBucket(initialSettings.bucketName);
        setToken(initialSettings.accessToken);
        setGeminiKey(initialSettings.geminiApiKey || '');
        setStorageClass(initialSettings.defaultStorageClass || StorageClass.COLDLINE);
        setCreateMsg(null);
    }
  }, [isOpen, initialSettings]);

  const cleanBucketName = () => {
    let cleanBucket = bucket.trim();
    if (cleanBucket.startsWith('gs://')) {
      cleanBucket = cleanBucket.slice(5);
    }
    return cleanBucket;
  };

  const handleSave = () => {
    onSave({ 
      projectId: projectId.trim(),
      bucketName: cleanBucketName(), 
      accessToken: token.trim(),
      defaultStorageClass: storageClass,
      geminiApiKey: geminiKey.trim()
    });
  };

  const handleCreateBucket = async () => {
    const cleanBucket = cleanBucketName();
    const cleanToken = token.trim();
    const cleanProject = projectId.trim();

    if (!cleanBucket || !cleanToken || !cleanProject) {
        setCreateMsg({ type: 'error', text: 'Project ID, Bucket Name, and Token are required.'});
        return;
    }

    setIsCreating(true);
    setCreateMsg(null);
    try {
        const service = new GCSService(cleanToken, cleanBucket);
        await service.createBucket(cleanProject, storageClass);
        setCreateMsg({ type: 'success', text: `Bucket '${cleanBucket}' created successfully with ${storageClass} class!` });
    } catch (e: any) {
        let msg = e.message;
        if (msg.includes('409')) msg = 'Bucket already exists or name is taken.';
        setCreateMsg({ type: 'error', text: msg });
    } finally {
        setIsCreating(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md bg-slate-900 border-slate-800 text-slate-100 max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <Settings className="w-5 h-5 text-blue-500" />
            GCS Configuration
          </DialogTitle>
          <DialogDescription className="text-slate-400">
            Configure your Google Cloud Storage connection details.
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <label className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">Project ID</label>
              <a 
                href="https://console.cloud.google.com" 
                target="_blank" 
                rel="noreferrer"
                className="text-[10px] text-blue-400 hover:text-blue-300 flex items-center gap-1 hover:underline"
              >
                Find in Console <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <Input 
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="bg-slate-800 border-slate-700 text-slate-100 focus-visible:ring-blue-500 placeholder:text-slate-500"
              placeholder="my-gcp-project-id"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
                <label className="text-sm font-medium leading-none">Bucket Name</label>
                <Input 
                    value={bucket}
                    onChange={(e) => setBucket(e.target.value)}
                    className="bg-slate-800 border-slate-700 text-slate-100 focus-visible:ring-blue-500 placeholder:text-slate-500"
                    placeholder="my-coldline-bucket"
                />
            </div>
            <div className="space-y-2">
                <label className="text-sm font-medium leading-none">Default Class</label>
                <select 
                    value={storageClass}
                    onChange={(e) => setStorageClass(e.target.value as StorageClass)}
                    className="flex h-10 w-full rounded-md border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                    <option value={StorageClass.STANDARD}>Standard</option>
                    <option value={StorageClass.NEARLINE}>Nearline</option>
                    <option value={StorageClass.COLDLINE}>Coldline</option>
                    <option value={StorageClass.ARCHIVE}>Archive</option>
                </select>
            </div>
          </div>

           {/* Create Bucket Feedback Area */}
           {createMsg && (
              <div className={cn(
                  "text-xs p-2 rounded flex items-center gap-2",
                  createMsg.type === 'success' ? 'bg-green-900/30 text-green-400' : 'bg-red-900/30 text-red-400'
              )}>
                  {createMsg.type === 'success' ? <Check className="w-3 h-3" /> : <AlertCircle className="w-3 h-3" />}
                  {createMsg.text}
              </div>
          )}

          {/* Quick Action: Create Bucket */}
          <Button 
              variant="outline"
              size="sm"
              type="button"
              onClick={handleCreateBucket}
              disabled={isCreating || !bucket || !token || !projectId}
              className="w-full border-slate-700 hover:bg-slate-800 text-slate-300 h-8 text-xs"
          >
              {isCreating ? <Loader2 className="w-3 h-3 animate-spin mr-2" /> : null}
              {isCreating ? `+ Create ${storageClass} Bucket` : `+ Create Bucket (if not exists)`}
          </Button>

          <div className="space-y-2">
            <label className="text-sm font-medium leading-none">Access Token</label>
            <Textarea 
              value={token}
              onChange={(e) => setToken(e.target.value)}
              className="bg-slate-800 border-slate-700 text-slate-100 focus-visible:ring-blue-500 font-mono text-xs min-h-[100px] placeholder:text-slate-500"
              placeholder="ya29..."
            />
            
            <button 
              type="button"
              onClick={() => setShowHelp(!showHelp)}
              className="text-xs text-blue-400 hover:text-blue-300 underline flex items-center gap-1"
            >
              <HelpCircle className="w-3 h-3" />
              How do I get a token?
            </button>

            {showHelp && (
              <div className="bg-slate-950 rounded border border-slate-800 p-3 text-xs text-slate-300 font-mono space-y-2">
                <p>
                  1. Install <a href="https://cloud.google.com/sdk/docs/install" target="_blank" rel="noreferrer" className="text-blue-400 hover:underline">Google Cloud CLI (gcloud)</a>.
                </p>
                <p>2. Login:<br/><span className="text-yellow-400 select-all">gcloud auth login</span></p>
                <p>3. Generate Token:<br/><span className="text-yellow-400 select-all">gcloud auth print-access-token</span></p>
              </div>
            )}
             
             <p className="text-[10px] text-yellow-600/80">
              Note: Your bucket must have CORS configured.
            </p>
          </div>

          <div className="space-y-2 border-t border-slate-800 pt-4">
            <div className="flex justify-between items-center">
                <label className="text-sm font-medium leading-none flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-purple-400" />
                    Gemini API Key (Optional)
                </label>
            </div>
            <Input 
              type="password"
              value={geminiKey}
              onChange={(e) => setGeminiKey(e.target.value)}
              className="bg-slate-800 border-slate-700 text-slate-100 focus-visible:ring-purple-500 placeholder:text-slate-500"
              placeholder="AI... (For Document Summaries)"
            />
             <p className="text-[10px] text-slate-500">
              Used to generate summaries for uploaded documents.
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button 
            onClick={handleSave}
            disabled={!bucket || !token}
            className="w-full bg-blue-600 hover:bg-blue-500 text-white"
          >
            Connect Vault
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
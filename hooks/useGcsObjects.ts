import { useCallback, useEffect, useState } from 'react';
import { AppSettings, GCSObject } from '../types';
import { GCSService } from '../services/gcsService';

type UseGcsObjectsOptions = {
  onAuthError?: () => void;
};

export const useGcsObjects = (
  settings: AppSettings,
  options: UseGcsObjectsOptions = {}
) => {
  const { onAuthError } = options;
  const [objects, setObjects] = useState<GCSObject[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!settings.bucketName || !settings.accessToken) return;

    setLoading(true);
    setError(null);
    try {
      const service = new GCSService(
        settings.accessToken.trim(),
        settings.bucketName.trim()
      );
      const items = await service.listObjects();
      const files = items.filter((i) => !i.name.endsWith('/'));
      setObjects(files);
    } catch (e: any) {
      let msg = e.message || 'Failed to connect to GCS';
      const statusCode = e.statusCode;

      if (statusCode === 404 || msg.includes('404')) {
        msg = `Bucket "${settings.bucketName}" not found.`;
      } else if (
        statusCode === 401 ||
        msg.includes('401') ||
        msg.toLowerCase().includes('invalid credentials')
      ) {
        msg = 'Access Token expired or invalid. Please generate a new token.';
        onAuthError?.();
      } else if (statusCode === 403 || msg.includes('403')) {
        msg = 'Permission denied. Please check your IAM permissions.';
      }

      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [onAuthError, settings.accessToken, settings.bucketName]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { objects, loading, error, refresh };
};

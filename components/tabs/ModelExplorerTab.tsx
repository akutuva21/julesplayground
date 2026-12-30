import React, { useEffect, useMemo, useRef, useState } from 'react';
import { loadModelCode } from '../../services/modelLoader';
import { findCatalogExampleByQuery } from '../../services/modelCatalog';
import { XIcon } from '../icons/XIcon';

interface ModelExplorerTabProps {
  onLoadModel?: (code: string, name: string, id: string) => void;
}

export const ModelExplorerTab: React.FC<ModelExplorerTabProps> = ({ onLoadModel }) => {
  const [loadingLabel, setLoadingLabel] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const requestIdRef = useRef(0);
  const isMountedRef = useRef(true);

  const iframeUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    // Enforce trailing slash on base URL to avoid relative URL resolving to the parent directory
    const baseUrl = import.meta.env.BASE_URL || '/';
    const base = window.location.origin + (baseUrl.endsWith('/') ? baseUrl : baseUrl + '/');
    return new URL('umap.html', base).toString();
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      requestIdRef.current += 1;
    };
  }, []);

  useEffect(() => {
    const handleMessage = async (event: MessageEvent) => {
      // SECURITY: Validate message origin to prevent cross-origin message spoofing
      if (event.origin !== window.location.origin) return;

      if (event.data?.type === 'LOAD_MODEL' && typeof event.data.id === 'string' && event.data.id.trim()) {
        const requestedId = event.data.id.trim();
        const reqId = ++requestIdRef.current;
        setLoadError(null);
        setLoadingLabel(requestedId);

        try {
          const example = await findCatalogExampleByQuery(requestedId);
          if (!isMountedRef.current || requestIdRef.current !== reqId) return;

          if (!example) {
            setLoadError(
              `Model "${requestedId}" was not found in the model catalog. Try searching for it in the Models gallery.`,
            );
            return;
          }

          setLoadingLabel(example.name);
          const code = example.code ?? (await loadModelCode(example.id));
          if (!isMountedRef.current || requestIdRef.current !== reqId) return;

          onLoadModel?.(code, example.name, example.id);
        } catch (err) {
          if (!isMountedRef.current || requestIdRef.current !== reqId) return;
          const detail = err instanceof Error ? err.message : String(err);
          setLoadError(
            `Could not load model "${requestedId}": ${detail}. Check your network connection or try loading it from the Models gallery.`,
          );
        } finally {
          if (isMountedRef.current && requestIdRef.current === reqId) {
            setLoadingLabel(null);
          }
        }
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [onLoadModel]);

  if (!iframeUrl) return null;

  return (
    <div className="h-full w-full min-h-0 flex flex-col gap-2 pb-4 rounded-2xl overflow-hidden relative">
      {loadingLabel && (
        <div
          role="status"
          className="rounded-md border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-900/30 px-3 py-2 text-xs text-blue-800 dark:text-blue-200 shrink-0"
        >
          Loading model &ldquo;{loadingLabel}&rdquo;…
        </div>
      )}
      {loadError && (
        <div
          role="alert"
          className="flex items-start justify-between gap-2 rounded-md border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/30 px-3 py-2 text-xs text-red-800 dark:text-red-200 shrink-0"
        >
          <span>{loadError}</span>
          <button
            type="button"
            aria-label="Dismiss model explorer error"
            onClick={() => setLoadError(null)}
            className="p-0.5 text-red-500 hover:text-red-700 dark:hover:text-red-100 rounded transition-colors flex-shrink-0"
          >
            <XIcon className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      <iframe
        src={iframeUrl}
        className="w-full flex-1 min-h-0 border-0 bg-slate-900"
        title="Model Explorer"
      />
    </div>
  );
};

export default ModelExplorerTab;

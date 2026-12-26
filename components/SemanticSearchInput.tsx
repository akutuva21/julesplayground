/**
 * Semantic search input component for the model gallery.
 * Provides natural language search with visual feedback on AI processing.
 */

import React, { useState, useCallback, useRef, useEffect } from 'react';
import { SearchIcon } from './icons/SearchIcon';
import { SparklesIcon } from './icons/SparklesIcon';
import { semanticSearch, preloadEmbeddingModel, SearchResult } from '@/services/semanticSearch';

interface SemanticSearchInputProps {
  onResults: (results: SearchResult[]) => void;
  onSearchStart: () => void;
  onSearchEnd: () => void;
  onQueryChange?: (query: string) => void;
  placeholder?: string;
}

export const SemanticSearchInput: React.FC<SemanticSearchInputProps> = ({
  onResults,
  onSearchStart,
  onSearchEnd,
  onQueryChange,
  placeholder = "Describe a model (e.g. 'MAPK cascade with scaffold')...",
}) => {
  const [query, setQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [isModelLoading, setIsModelLoading] = useState(() => {
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    return !/firefox/i.test(ua);
  });
  const [error, setError] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestIdRef = useRef(0);

  // Preload embedding model on mount
  useEffect(() => {
    if (!isModelLoading) {
      return;
    }

    preloadEmbeddingModel();
    // Model loads in background; we'll know it's ready when first search succeeds
    const timer = setTimeout(() => setIsModelLoading(false), 3000);
    return () => clearTimeout(timer);
  }, [isModelLoading]);

  // Cancel any pending debounce timer or in-flight search on unmount
  useEffect(() => {
    return () => {
      requestIdRef.current += 1;
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, []);

  const performSearch = useCallback(async (searchQuery: string) => {
    const requestId = ++requestIdRef.current;

    if (!searchQuery.trim()) {
      setIsSearching(false);
      setError(null);
      onResults([]);
      onSearchEnd();
      return;
    }

    setIsSearching(true);
    setError(null);
    onSearchStart();

    try {
      const results = await semanticSearch(searchQuery, 20);
      if (requestIdRef.current !== requestId) return;
      onResults(results);
    } catch (err) {
      if (requestIdRef.current !== requestId) return;
      console.error('Semantic search failed:', err);
      setError('Search unavailable. Try a keyword search instead.');
      onResults([]);
    } finally {
      if (requestIdRef.current === requestId) {
        setIsSearching(false);
        onSearchEnd();
      }
    }
  }, [onResults, onSearchStart, onSearchEnd]);

  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const newQuery = e.target.value;
    setQuery(newQuery);
    onQueryChange?.(newQuery);

    // Debounce search and invalidate any earlier in-flight request
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    if (!newQuery.trim()) {
      requestIdRef.current += 1;
      setIsSearching(false);
      setError(null);
      onResults([]);
      onSearchEnd();
      return;
    }

    debounceRef.current = setTimeout(() => {
      void performSearch(newQuery);
    }, 300);
  }, [performSearch, onQueryChange, onResults, onSearchEnd]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
      void performSearch(query);
    }
  }, [query, performSearch]);

  const handleClear = useCallback(() => {
    requestIdRef.current += 1;
    setQuery('');
    setIsSearching(false);
    setError(null);
    onQueryChange?.('');
    onResults([]);
    onSearchEnd();
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
  }, [onResults, onQueryChange, onSearchEnd]);

  return (
    <div className="relative">
      <div className="relative">
        {/* Search icon or loading spinner */}
        <div className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
          {isSearching ? (
            <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          ) : (
            <SearchIcon className="w-5 h-5 text-slate-400" aria-hidden="true" />
          )}
        </div>

        <input
          type="text"
          value={query}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-label="Semantic search"
          className="w-full pl-10 pr-24 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 dark:border-slate-700 bg-white dark:bg-slate-900 dark:bg-slate-800 text-slate-800 dark:text-slate-200 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary select-text"
        />

        {/* Clear button when there's a query */}
        {query && (
          <button
            onClick={handleClear}
            className="absolute right-24 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
            title="Clear search"
            aria-label="Clear search"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}

        {/* AI badge */}
        <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5 pointer-events-none">
          <SparklesIcon className="w-4 h-4 text-amber-500" />
          <span className="text-xs font-medium text-amber-600 dark:text-amber-400">
            {isModelLoading ? 'Loading AI...' : 'AI Search'}
          </span>
        </div>
      </div>

      {/* Error message */}
      {error && (
        <p className="mt-1 text-xs text-red-500 dark:text-red-400">{error}</p>
      )}

      {/* Helper text */}
      {!error && query.length === 0 && (
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Try natural language queries like "receptor binding" or "gene regulation feedback loop"
        </p>
      )}
    </div>
  );
};

export type { SearchResult };

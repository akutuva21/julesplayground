import { useState, useEffect, useCallback } from 'react';

type Theme = 'light' | 'dark';

const themeListeners = new Set<(theme: Theme) => void>();

function readInitialTheme(): Theme {
  if (typeof window === 'undefined') return 'light';
  const saved = localStorage.getItem('theme');
  if (saved === 'dark' || saved === 'light') return saved;
  if (window.document.documentElement.classList.contains('dark')) return 'dark';
  return 'light';
}

function applyThemeToDocument(next: Theme): void {
  const root = window.document.documentElement;
  root.classList.remove('light', 'dark');
  root.classList.add(next);
  localStorage.setItem('theme', next);
  themeListeners.forEach((listener) => listener(next));
}

export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(readInitialTheme);

  const toggleTheme = useCallback(() => {
    setTheme((prevTheme) => {
      const next: Theme = prevTheme === 'light' ? 'dark' : 'light';
      applyThemeToDocument(next);
      return next;
    });
  }, []);

  useEffect(() => {
    const root = window.document.documentElement;
    const saved = localStorage.getItem('theme');
    if (saved !== 'dark' && saved !== 'light') {
      root.classList.remove('light', 'dark');
      root.classList.add(theme);
      localStorage.setItem('theme', theme);
    } else if (!root.classList.contains(theme)) {
      root.classList.remove('light', 'dark');
      root.classList.add(theme);
    }
  }, [theme]);

  useEffect(() => {
    themeListeners.add(setTheme);

    const observer =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(() => {
            const isDark = window.document.documentElement.classList.contains('dark');
            setTheme((prev) => {
              const next: Theme = isDark ? 'dark' : 'light';
              return prev === next ? prev : next;
            });
          })
        : null;

    observer?.observe(window.document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    return () => {
      themeListeners.delete(setTheme);
      observer?.disconnect();
    };
  }, []);

  return [theme, toggleTheme];
}

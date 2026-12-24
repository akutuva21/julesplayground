import React, { Suspense, lazy, useState } from 'react';
import type { CustomExpression, ExpressionInputPanelProps } from './ExpressionInputPanel';

const LazyExpressionInputPanel = lazy(() =>
  import('./ExpressionInputPanel').then((module) => ({ default: module.ExpressionInputPanel })),
);

export type { CustomExpression };

export const ExpressionInputToggle: React.FC<ExpressionInputPanelProps> = (props) => {
  const [hasOpened, setHasOpened] = useState(props.expressions.length > 0);

  if (hasOpened || props.expressions.length > 0) {
    return (
      <Suspense
        fallback={
          <div className="border-t border-slate-200 dark:border-slate-700 pt-3 mt-3">
            <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
              <span className="rotate-90">▶</span>
              <span className="font-medium">Custom Expressions</span>
              <span className="text-xs text-slate-500 dark:text-slate-400">Loading…</span>
            </div>
          </div>
        }
      >
        <LazyExpressionInputPanel {...props} initialExpanded={hasOpened} />
      </Suspense>
    );
  }

  return (
    <div className="border-t border-slate-200 dark:border-slate-700 pt-3 mt-3">
      <button
        type="button"
        onClick={() => setHasOpened(true)}
        aria-expanded={false}
        aria-controls="custom-expressions-panel"
        aria-label="Toggle custom expressions panel"
        className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300 hover:text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 rounded"
      >
        <span className="transform transition-transform">▶</span>
        <span className="font-medium">Custom Expressions</span>
      </button>
    </div>
  );
};

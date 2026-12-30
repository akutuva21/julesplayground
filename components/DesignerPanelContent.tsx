import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MonacoEditor } from './MonacoEditor';
import { BioParser } from '../services/grammar/parser';
import { BNGLGenerator } from '../services/grammar/generator';
import { Button } from './ui/Button';
import { BNGLModel } from '../types';
import { Card } from './ui/Card';

const NOOP = () => {};

const LazyCheatsheetModal = lazy(() =>
  import('./CheatsheetModal').then((module) => ({ default: module.CheatsheetModal })),
);

const LazyDesignerIndraPanel = lazy(() =>
  import('./DesignerIndraPanel').then((module) => ({ default: module.DesignerIndraPanel })),
);

export interface DesignerPanelProps {
  isCollapsed?: boolean;
  onExpand?: () => void;
  text: string;
  onTextChange: (text: string) => void;
  modelName?: string | null;
  onModelNameChange?: (name: string | null) => void;
  onCodeChange: (code: string) => void;
  onParse: (codeOverride?: string) => Promise<BNGLModel | null>;
  onSimulate: (model?: BNGLModel) => void;
}

type DesignerTab = 'grammar' | 'indra-nlp' | 'indra-db';

const DESIGNER_TABS: ReadonlyArray<readonly [DesignerTab, string]> = [
  ['grammar', 'Local Grammar'],
  ['indra-nlp', 'INDRA NLP'],
  ['indra-db', 'INDRA Database'],
];

const DEFAULT_TEXT = `# Welcome to Bio-Designer
# Write biology in natural language!

# Define your molecules
Define Lck
Define TCR with sites itam
Define Zap70
Define SHP1

# Describe interactions (many synonyms work!)
Lck binds TCR
Lck phosphorylates TCR at itam

# The parser understands flexible phrasing:
# "binds", "interacts with", "associates with", "recruits" all work!

# Initialize molecules
Start with 100 of Lck
Start with 100 of TCR
Start with 50 of Zap70
Start with 20 of SHP1

# Run simulation
Simulate for 0.25s with 200 steps
`;

function previewLineCount(code: string | null): string {
  if (!code) return 'No code generated';
  return `${code.split('\n').length} lines`;
}

export interface DesignerGrammarSyncState {
  canSync: boolean;
  reason: string | null;
  validCount: number;
  invalidCount: number;
}

export function getDesignerGrammarSyncState(
  text: string,
  sentences: ReadonlyArray<{ type: string; isValid: boolean }>,
  generatedCode: string,
): DesignerGrammarSyncState {
  const validCount = sentences.filter((s) => s.isValid && s.type !== 'COMMENT').length;
  const invalidCount = sentences.filter((s) => s.type === 'INVALID').length;

  if (!text.trim()) {
    return {
      canSync: false,
      reason: 'Enter at least one biological statement (or click Load Example) before syncing.',
      validCount,
      invalidCount,
    };
  }

  if (validCount === 0 || !generatedCode.trim()) {
    return {
      canSync: false,
      reason: 'No valid biological statements found. Check the Logic Parser or click Cheatsheet for supported phrasing.',
      validCount,
      invalidCount,
    };
  }

  return {
    canSync: true,
    reason: null,
    validCount,
    invalidCount,
  };
}

export const DesignerPanelContent: React.FC<DesignerPanelProps> = ({
  isCollapsed,
  onExpand,
  text,
  onTextChange,
  modelName,
  onModelNameChange,
  onCodeChange,
  onParse,
  onSimulate,
}) => {
  const didInitializeDefaultRef = useRef(false);
  const displayText = text;
  const [activeTab, setActiveTab] = useState<DesignerTab>('grammar');
  const [isCheatsheetOpen, setIsCheatsheetOpen] = useState(false);
  const [isIndraGuideOpen, setIsIndraGuideOpen] = useState(false);

  const sentences = useMemo(() => BioParser.parseDocument(displayText), [displayText]);

  const lastGeneratedCode = useMemo(() => {
    const validSentences = sentences.filter((sentence) => sentence.isValid && sentence.type !== 'COMMENT');
    if (validSentences.length === 0) return '';

    try {
      return BNGLGenerator.generate(sentences);
    } catch (error) {
      console.error('Generation failed', error);
      return '';
    }
  }, [sentences]);

  const grammarSyncState = useMemo(
    () => getDesignerGrammarSyncState(displayText, sentences, lastGeneratedCode),
    [displayText, sentences, lastGeneratedCode],
  );

  useEffect(() => {
    if (!didInitializeDefaultRef.current) {
      didInitializeDefaultRef.current = true;
      if (!text) {
        onTextChange(DEFAULT_TEXT);
      }
    }
  }, [onTextChange, text]);

  async function handleGrammarSync() {
    if (!lastGeneratedCode) return;
    onCodeChange(lastGeneratedCode);
    const parsedModel = await onParse(lastGeneratedCode);
    if (parsedModel) {
      onSimulate(parsedModel);
    }
  }

  function handleModelNameChange(event: React.ChangeEvent<HTMLInputElement>) {
    const value = event.target.value;
    onModelNameChange?.(value.trim() ? value : null);
  }

  const handleParseAndSimulate = useCallback(async (code: string) => {
    onCodeChange(code);
    const parsedModel = await onParse(code);
    if (parsedModel) {
      onSimulate(parsedModel);
    }
  }, [onCodeChange, onParse, onSimulate]);

  if (isCollapsed) {
    return (
      <Card
        className="flex h-full w-full cursor-pointer flex-col items-center justify-start overflow-hidden border-r border-slate-200 bg-slate-50 py-6 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"
        onClick={() => onExpand?.()}
        data-testid="designer-panel-collapsed"
        aria-label="Designer panel (collapsed)"
      >
        <div
          className="mt-4 mb-auto flex items-center gap-3 whitespace-nowrap pointer-events-none"
          style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
        >
          <span className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-600 dark:text-slate-300">Designer</span>
        </div>

        <div className="mt-auto flex flex-col items-center gap-5 pb-4">
          <div className="group flex flex-col items-center gap-1">
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                void handleGrammarSync();
              }}
              disabled={!grammarSyncState.canSync}
              className="h-11 w-11 rounded-full border border-blue-500 bg-blue-600 text-xl text-white shadow-lg transition-all hover:scale-110 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
              title={grammarSyncState.reason ?? 'Sync and visualize'}
              aria-label="Sync and visualize"
            >
              <span className="pl-1">↻</span>
            </button>
            <span className="text-[8px] font-black uppercase text-blue-600 opacity-0 transition-opacity group-hover:opacity-100">Sync</span>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <div className="flex h-full flex-col border-r border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900" role="region" aria-label="Designer panel">
      <div className="border-b border-slate-200 bg-white px-4 py-4 dark:border-slate-700 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold">Designer Mode</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Build models from local grammar or INDRA-backed biological statements.
            </p>
          </div>
          <div className="flex gap-2">
            {activeTab === 'grammar' && (
              <>
                {!displayText.trim() && (
                  <Button variant="subtle" onClick={() => onTextChange(DEFAULT_TEXT)} className="text-xs">
                    Load Example
                  </Button>
                )}
                <Button variant="subtle" onClick={() => setIsCheatsheetOpen(true)} className="text-xs">
                  Cheatsheet
                </Button>
                <Button
                  variant="primary"
                  onClick={() => void handleGrammarSync()}
                  disabled={!grammarSyncState.canSync}
                  title={grammarSyncState.reason ?? 'Sync generated BNGL and simulate'}
                  className="text-xs"
                >
                  Sync and Visualize
                </Button>
              </>
            )}
            {(activeTab === 'indra-nlp' || activeTab === 'indra-db') && (
              <Button variant="subtle" onClick={() => setIsIndraGuideOpen(true)} className="text-xs">
                INDRA Guide
              </Button>
            )}
          </div>
        </div>

        <div
          className="mt-4 flex flex-wrap gap-2"
          role="tablist"
          aria-label="Designer input mode"
          onKeyDown={(event) => {
            const currentIndex = DESIGNER_TABS.findIndex(([tab]) => tab === activeTab);
            let nextIndex: number | null = null;
            if (event.key === 'ArrowRight') {
              nextIndex = (currentIndex + 1) % DESIGNER_TABS.length;
            } else if (event.key === 'ArrowLeft') {
              nextIndex = (currentIndex - 1 + DESIGNER_TABS.length) % DESIGNER_TABS.length;
            } else if (event.key === 'Home') {
              nextIndex = 0;
            } else if (event.key === 'End') {
              nextIndex = DESIGNER_TABS.length - 1;
            }
            if (nextIndex === null) return;
            event.preventDefault();
            const [nextTab] = DESIGNER_TABS[nextIndex];
            setActiveTab(nextTab);
            const nextBtn = event.currentTarget.querySelector<HTMLButtonElement>(`#designer-tab-${nextTab}`);
            nextBtn?.focus();
          }}
        >
          {DESIGNER_TABS.map(([tab, label]) => (
            <button
              key={tab}
              id={`designer-tab-${tab}`}
              type="button"
              onClick={() => setActiveTab(tab)}
              aria-selected={activeTab === tab}
              tabIndex={activeTab === tab ? 0 : -1}
              role="tab"
              aria-controls={tab === 'grammar' ? 'designer-tabpanel-grammar' : 'designer-tabpanel-indra'}
              className={`rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 ${
                activeTab === tab
                  ? 'border-primary bg-primary text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 pt-4">
        <div className="mb-3">
          <label htmlFor="designer-model-name" className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Model Name
          </label>
          <input
            id="designer-model-name"
            type="text"
            value={modelName ?? ''}
            onChange={handleModelNameChange}
            placeholder="Optional model title (for editor/export)"
            className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
        {activeTab === 'grammar' ? (
          <div
            className="flex min-h-0 flex-1 flex-col gap-4 pb-4"
            id="designer-tabpanel-grammar"
            role="tabpanel"
            aria-labelledby="designer-tab-grammar"
          >
            {!grammarSyncState.canSync && grammarSyncState.reason && (
              <div
                role={displayText.trim() ? 'alert' : 'status'}
                className={`rounded-md border px-3 py-2 text-xs font-medium ${
                  displayText.trim()
                    ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
                    : 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                {grammarSyncState.reason}
              </div>
            )}
            <div className="flex min-h-0 flex-[1.35] gap-4">
              <div className="flex min-h-0 flex-1 flex-col">
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">Natural Language Input</h3>
                <textarea
                  className="flex-1 resize-none rounded-md border border-slate-200 bg-white p-4 font-mono text-sm outline-none focus:border-transparent focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800"
                  value={displayText}
                  onChange={(event) => onTextChange(event.target.value)}
                  spellCheck={false}
                  placeholder="Type your biological sentences here..."
                  aria-label="Natural language input"
                />
              </div>

              <div className="flex w-1/4 min-h-0 flex-col">
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">Logic Parser</h3>
                <div
                  tabIndex={0}
                  role="region"
                  aria-label="Logic parser output"
                  className="flex-1 overflow-y-auto rounded-md border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  <div className="space-y-1">
                    {sentences.filter((sentence) => sentence.type !== 'COMMENT' && sentence.type !== 'COMPARTMENT').map((sentence) => (
                      <div
                        key={sentence.id}
                        className={`rounded border-l-4 p-2 text-xs ${
                          sentence.type === 'INVALID'
                            ? 'border-red-500 bg-red-50 dark:bg-red-900/20'
                            : 'border-green-500 bg-green-50 dark:bg-green-900/20'
                        }`}
                      >
                        <div className="mb-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">{sentence.type}</div>
                        {sentence.type === 'INVALID' ? (
                          <div className="font-medium text-red-700 dark:text-red-300">{sentence.error?.message || 'Syntax Error'}</div>
                        ) : (
                          <div className="truncate font-medium text-slate-700 dark:text-slate-200" title={sentence.text}>
                            {sentence.text}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-1 flex h-40 flex-col border-t border-slate-200 pt-3 dark:border-slate-800">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">Generated BNGL Code</h3>
                <span className="text-xs text-slate-600 dark:text-slate-300">{previewLineCount(lastGeneratedCode || null)}</span>
              </div>
              <div className="min-h-0 flex-1 overflow-hidden rounded-md border border-slate-200 shadow-sm dark:border-slate-700">
                <MonacoEditor
                  value={lastGeneratedCode || '# BNGL code will appear here as you type...'}
                  onChange={NOOP}
                  language="bngl"
                  readOnly
                  borderless
                  modelUri="designer-local-bngl-preview"
                  ariaLabel="Generated BNGL code"
                />
              </div>
            </div>
          </div>
        ) : (
          <Suspense fallback={<div className="flex flex-1 items-center justify-center text-sm text-slate-600 dark:text-slate-300">Loading INDRA tools…</div>}>
            <LazyDesignerIndraPanel
              activeTab={activeTab}
              isIndraGuideOpen={isIndraGuideOpen}
              onOpenIndraGuide={() => setIsIndraGuideOpen(true)}
              onCloseIndraGuide={() => setIsIndraGuideOpen(false)}
              onCodeChange={onCodeChange}
              onParseAndSimulate={handleParseAndSimulate}
            />
          </Suspense>
        )}
      </div>

      {isCheatsheetOpen && (
        <Suspense fallback={null}>
          <LazyCheatsheetModal isOpen={isCheatsheetOpen} onClose={() => setIsCheatsheetOpen(false)} />
        </Suspense>
      )}
    </div>
  );
};

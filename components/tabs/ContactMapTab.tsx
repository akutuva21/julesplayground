import React, { useMemo, useState, useEffect, useRef, useCallback } from 'react';
import { BNGLModel, SimulationResults } from '../../types';
import { ContactMapViewer } from '../ContactMapViewer';
import { LoadingSpinner } from '../ui/LoadingSpinner';
import type { ContactMap } from '../../types/visualization';
import type { RuleOverlay } from '../../services/visualization/ruleOverlay';
import type { ContactMapSnapshot } from '../../services/visualization/dynamicContactMap';
import { bnglService } from '../../services/bnglService';
import { getRegisteredModelSource } from '../../services/modelSourceRegistry';

interface ContactMapTabProps {
    model: BNGLModel | null;
    results?: SimulationResults | null;
    onSelectRule?: (ruleId: string) => void;
}


export const ContactMapTab: React.FC<ContactMapTabProps> = ({ model, results, onSelectRule }) => {
    const [selectedOverlayIndex, setSelectedOverlayIndex] = useState<number | null>(null);
    const [timeIndex, setTimeIndex] = useState(0);
    const [isPlaying, setIsPlaying] = useState(false);
    const [dynamicEnabled, setDynamicEnabled] = useState(false);
    const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

    const [bng3State, setBng3State] = useState<{
        model: BNGLModel;
        contactMap: ContactMap | null;
        error: string | null;
    } | null>(null);

    const bng3Source = useMemo(() => {
        if (!model || typeof Worker === 'undefined' || typeof bnglService?.exportText !== 'function') {
            return null;
        }
        return getRegisteredModelSource(model) ?? null;
    }, [model]);

    useEffect(() => {
        if (!model || !bng3Source) {
            return;
        }
        let cancelled = false;
        void bnglService
            .exportText('contactmap', { outputFormat: 'json', description: 'BNG3 Contact Map' }, bng3Source)
            .then(({ text }) => {
                if (cancelled) return;
                if (!text.trim()) {
                    setBng3State({ model, contactMap: null, error: null });
                    return;
                }
                const parsed = JSON.parse(text) as ContactMap;
                if (Array.isArray(parsed?.nodes) && Array.isArray(parsed?.edges)) {
                    setBng3State({ model, contactMap: parsed, error: null });
                } else {
                    setBng3State({ model, contactMap: null, error: null });
                }
            })
            .catch((err) => {
                if (!cancelled) {
                    setBng3State({
                        model,
                        contactMap: null,
                        error: err instanceof Error ? err.message : String(err),
                    });
                }
            });
        return () => {
            cancelled = true;
        };
    }, [model, bng3Source]);

    const bng3ResolvedForModel = Boolean(bng3State && bng3State.model === model);
    const isBng3Pending = Boolean(bng3Source) && !bng3ResolvedForModel;
    const bng3ContactMap = bng3ResolvedForModel ? bng3State!.contactMap : null;
    const bng3Error = bng3ResolvedForModel ? bng3State!.error : null;

    const needsLocalFallback = Boolean(model) && !isBng3Pending && !bng3ContactMap;
    const [localState, setLocalState] = useState<{
        model: BNGLModel;
        contactMap: ContactMap;
    } | null>(null);

    useEffect(() => {
        if (!needsLocalFallback || !model) {
            return;
        }
        let cancelled = false;
        void Promise.all([
            import('../../services/visualization/contactMapBuilder'),
            import('../../services/ruleIdentity'),
        ]).then(([{ buildContactMap }, { getRuleId, getRuleLabel }]) => {
            if (cancelled) return;
            const built = buildContactMap(model.reactionRules ?? [], model.moleculeTypes, {
                getRuleId,
                getRuleLabel,
            });
            setLocalState({ model, contactMap: built });
        });
        return () => {
            cancelled = true;
        };
    }, [needsLocalFallback, model]);

    const localResolvedForModel = Boolean(localState && localState.model === model);
    const isMapPending = isBng3Pending || (needsLocalFallback && !localResolvedForModel);
    const contactMap: ContactMap = bng3ContactMap ?? (localResolvedForModel ? localState!.contactMap : { nodes: [], edges: [] });

    const reactionRules = useMemo(() => model?.reactionRules ?? [], [model]);
    const ruleOverlayOptions = useMemo(
        () => reactionRules.map((rule, ruleIndex) => ({
            ruleIndex,
            ruleName: rule.name ?? `Rule ${ruleIndex + 1}`,
        })),
        [reactionRules],
    );

    const hasDynamicSpeciesData = Boolean(
        results?.speciesHeaders?.length && results?.speciesData?.length,
    );

    const [snapshotState, setSnapshotState] = useState<{
        model: BNGLModel;
        results: SimulationResults;
        snapshots: ContactMapSnapshot[];
    } | null>(null);

    useEffect(() => {
        if (!dynamicEnabled || !results || !model || !hasDynamicSpeciesData) {
            return;
        }
        if (snapshotState && snapshotState.model === model && snapshotState.results === results) {
            return;
        }
        let cancelled = false;
        void import('../../services/visualization/dynamicContactMap').then(({ buildContactMapSnapshots }) => {
            if (cancelled) return;
            setSnapshotState({
                model,
                results,
                snapshots: buildContactMapSnapshots(results),
            });
        });
        return () => {
            cancelled = true;
        };
    }, [dynamicEnabled, hasDynamicSpeciesData, results, model, snapshotState]);

    const snapshots = (dynamicEnabled && snapshotState && snapshotState.model === model && snapshotState.results === results)
        ? snapshotState.snapshots
        : [];

    // Track previous model/results to reset state immediately during render if they change.
    // This avoids "stale" animation frames from firing for the old model during transitions.
    const [prevModel, setPrevModel] = useState<BNGLModel | null>(model);
    const [prevResults, setPrevResults] = useState<SimulationResults | null>(results || null);
    if (prevModel !== model || prevResults !== (results || null)) {
        setPrevModel(model);
        setPrevResults(results || null);
        if (isPlaying) setIsPlaying(false);
        if (dynamicEnabled) setDynamicEnabled(false);
        if (selectedOverlayIndex !== null) setSelectedOverlayIndex(null);
        if (timeIndex !== 0) setTimeIndex(0);
    }

    // Auto-play animation
    const handlePlayPause = useCallback(() => {
        setIsPlaying(prev => !prev);
    }, []);

    useEffect(() => {
        if (isPlaying && snapshots.length > 1) {
            intervalRef.current = setInterval(() => {
                setTimeIndex(prev => {
                    // Safe guard: if snapshots changed out from under us, stop.
                    if (snapshots.length === 0) {
                        setIsPlaying(false);
                        return 0;
                    }
                    if (prev >= snapshots.length - 1) {
                        setIsPlaying(false);
                        return prev;
                    }
                    return prev + 1;
                });
            }, 200);
        }
        return () => {
            if (intervalRef.current) {
                clearInterval(intervalRef.current);
                intervalRef.current = null;
            }
        };
    }, [isPlaying, snapshots.length]);

    // Mutual exclusion: rule overlay uses CSS classes, dynamic uses inline styles.
    // Both active at once causes inline styles to win, breaking rule highlights.
    const [overlayState, setOverlayState] = useState<{
        model: BNGLModel;
        ruleIndex: number;
        overlay: RuleOverlay | null;
    } | null>(null);

    useEffect(() => {
        if (dynamicEnabled || selectedOverlayIndex === null || !model) {
            return;
        }
        const rule = reactionRules[selectedOverlayIndex];
        if (!rule) return;
        let cancelled = false;
        void import('../../services/visualization/buildRuleOverlays').then(({ buildRuleOverlays }) => {
            if (cancelled) return;
            const [overlay] = buildRuleOverlays([rule]);
            setOverlayState({
                model,
                ruleIndex: selectedOverlayIndex,
                overlay: overlay
                    ? {
                        ...overlay,
                        ruleIndex: selectedOverlayIndex,
                        ruleName: rule.name ?? `Rule ${selectedOverlayIndex + 1}`,
                    }
                    : null,
            });
        });
        return () => {
            cancelled = true;
        };
    }, [dynamicEnabled, model, reactionRules, selectedOverlayIndex]);

    const selectedOverlay: RuleOverlay | null = (
        !dynamicEnabled
        && selectedOverlayIndex !== null
        && overlayState
        && overlayState.model === model
        && overlayState.ruleIndex === selectedOverlayIndex
    )
        ? overlayState.overlay
        : null;

    const currentSnapshot: ContactMapSnapshot | null =
        (dynamicEnabled && selectedOverlayIndex === null && snapshots.length > 0)
            ? (snapshots[timeIndex] ?? null)
            : null;

    if (!model) {
        return <div className="text-slate-500 dark:text-slate-400">Parse a model to view the contact map.</div>;
    }

    return (
        <div className="flex h-full flex-col gap-3">
            {bng3Error && (
                <div className="text-xs text-red-700 bg-red-50 dark:text-red-200 dark:bg-red-900/30 border border-red-200 dark:border-red-800 rounded px-3 py-2" role="alert">
                    BNG3 contact map failed: {bng3Error}
                </div>
            )}
            {/* Rule Overlay Selector */}
            {ruleOverlayOptions.length > 0 && (
                <div className="flex items-center gap-2 bg-white dark:bg-slate-900 p-2 rounded-md border border-slate-200 dark:border-slate-700">
                    <label
                        htmlFor="contact-map-rule-overlay"
                        className="text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap"
                    >
                        Rule Overlay:
                    </label>
                    <select
                        id="contact-map-rule-overlay"
                        aria-label="Rule Overlay"
                        className="flex-1 text-xs rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 px-2 py-1 truncate"
                        value={selectedOverlayIndex ?? ''}
                        onChange={(e) => {
                            const val = e.target.value;
                            if (val === '') {
                                setSelectedOverlayIndex(null);
                            } else {
                                setSelectedOverlayIndex(parseInt(val, 10));
                                setDynamicEnabled(false);
                            }
                        }}
                    >
                        <option value="">None (show all)</option>
                        {ruleOverlayOptions.map((option) => (
                            <option key={option.ruleIndex} value={option.ruleIndex}>
                                {option.ruleName}
                            </option>
                        ))}
                    </select>
                    {selectedOverlay && (
                        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                            <span className="flex items-center gap-1">
                                <span className="inline-block w-2 h-2 rounded-full bg-[#e74c3c]" />
                                {selectedOverlay.center.stateChanges.size
                                    + selectedOverlay.center.bondsAdded.length
                                    + selectedOverlay.center.bondsRemoved.length
                                    + selectedOverlay.center.moleculesAdded.size
                                    + selectedOverlay.center.moleculesRemoved.size} changes
                            </span>
                            <span className="flex items-center gap-1">
                                <span className="inline-block w-2 h-2 rounded-full bg-[#3498db]" />
                                {selectedOverlay.context.testedComponents.size
                                    + selectedOverlay.context.requiredBonds.length} tested
                            </span>
                        </div>
                    )}
                </div>
            )}

            {/* Dynamic Contact Map Controls */}
            {hasDynamicSpeciesData && (
                <div className="flex items-center gap-3 bg-white dark:bg-slate-900 p-2 rounded-md border border-slate-200 dark:border-slate-700">
                    <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                        <input
                            type="checkbox"
                            checked={dynamicEnabled}
                            onChange={(e) => {
                                setDynamicEnabled(e.target.checked);
                                if (e.target.checked) setSelectedOverlayIndex(null);
                            }}
                            className="rounded border-slate-300 dark:border-slate-600 text-teal-600"
                        />
                        Dynamic
                    </label>
                    {dynamicEnabled && snapshots.length > 0 && (
                        <>
                            <button
                                type="button"
                                onClick={handlePlayPause}
                                aria-label={isPlaying ? 'Pause animation' : 'Play animation'}
                                className="text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-600"
                            >
                                {isPlaying ? '⏸ Pause' : '▶ Play'}
                            </button>
                            <input
                                type="range"
                                min={0}
                                max={snapshots.length - 1}
                                value={timeIndex}
                                onChange={(e) => {
                                    setTimeIndex(parseInt(e.target.value, 10));
                                    setIsPlaying(false);
                                }}
                                className="flex-1"
                                aria-label="Time slider"
                            />
                            <span className="text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap tabular-nums">
                                t = {currentSnapshot?.time.toFixed(2) ?? '0'}
                            </span>
                        </>
                    )}
                </div>
            )}

            {/* Contact Map */}
            <section className="h-full flex flex-col">
                <div className="flex-1 min-h-[500px] border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden relative">
                    {isMapPending ? (
                        <div className="flex h-full min-h-[500px] flex-col items-center justify-center bg-white dark:bg-slate-900 rounded-lg">
                            <LoadingSpinner className="w-8 h-8 text-[#0ea5e9]" />
                            <span className="mt-3 text-sm font-medium text-slate-600 dark:text-slate-300">Computing Contact Map...</span>
                        </div>
                    ) : (
                        <ContactMapViewer
                            contactMap={contactMap}
                            onSelectRule={onSelectRule}
                            ruleOverlay={selectedOverlay}
                            dynamicSnapshot={currentSnapshot}
                        />
                    )}
                </div>
            </section>
        </div>
    );
};

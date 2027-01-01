import React, { useMemo } from 'react';
import type { SimulationResults } from '../types';
import { TimeSeriesChart, type TimeSeriesSeries } from './charts/TimeSeriesChart';
import { ResultsExportControl } from './ResultsExportDialog';
import { createStructuredAnalysisResultsExportDescriptor, createTextArtifact } from '../services/resultsExport';
import { toCsvTable } from '../src/utils/download';

export interface ComparisonResultsViewProps {
  baseResults: SimulationResults;
  comparisonResults: SimulationResults;
  mergedData: Record<string, number>[];
  observableNames: string[];
  chartSeries: TimeSeriesSeries[];
  visibleObservables: Set<string>;
  onToggleObservable: (name: string) => void;
  onIsolateObservable: (name: string) => void;
  displayedParam: string;
  displayedFactor: number;
  controlsOutOfSync: boolean;
  comparisonModelSource: string | null;
}

const ComparisonResultsView: React.FC<ComparisonResultsViewProps> = ({
  baseResults,
  comparisonResults,
  mergedData,
  observableNames,
  chartSeries,
  visibleObservables,
  onToggleObservable,
  onIsolateObservable,
  displayedParam,
  displayedFactor,
  controlsOutOfSync,
  comparisonModelSource,
}) => {
  const allHeaders = useMemo(
    () => (mergedData.length > 0 ? Object.keys(mergedData[0] ?? {}) : []),
    [mergedData],
  );

  // Memoize base-vs-modified difference artifact independently of visibleObservables
  // so toggling legend visibility does not recompute differences across all time points.
  const differenceArtifact = useMemo(() => {
    const differenceHeaders = ['time', ...observableNames];
    const differenceRows = baseResults.data.map((point, index) => {
      const modified = comparisonResults.data[index];
      const row: Record<string, number> = { time: point.time };
      for (let j = 0; j < observableNames.length; j++) {
        const name = observableNames[j];
        row[name] = (modified?.[name] ?? 0) - (point[name] ?? 0);
      }
      return row;
    });

    return createTextArtifact({
      id: 'comparison-differences',
      label: 'Derived differences',
      kind: 'analysis',
      description: 'Modified-scenario minus base-scenario values at each shared time point.',
      format: { value: 'csv', label: 'CSV' },
      path: 'analysis/differences.csv',
      mimeType: 'text/csv',
      selectedByDefault: true,
      estimatedBytes: differenceRows.length * Math.max(1, differenceHeaders.length) * 18,
      build: () => toCsvTable(differenceRows, differenceHeaders),
    });
  }, [baseResults, comparisonResults, observableNames]);

  const exportDescriptor = useMemo(() => {
    if (mergedData.length === 0) return null;
    const currentHeaders = allHeaders.filter((header) => header === 'time' || visibleObservables.has(header));
    const currentRows = currentHeaders.length > 1
      ? mergedData.map((row) => {
        const filtered: Record<string, number> = {};
        for (let j = 0; j < currentHeaders.length; j++) {
          const header = currentHeaders[j];
          filtered[header] = row[header];
        }
        return filtered;
      })
      : [];

    return createStructuredAnalysisResultsExportDescriptor({
      analysisType: 'What-if comparison',
      filenamePrefix: 'what-if-comparison',
      result: { base: baseResults, modified: comparisonResults },
      resultFileName: 'comparison-result',
      resultLabel: 'Base and modified simulation results',
      resultDescription: 'Both complete trajectories used in the comparison.',
      modelSource: comparisonModelSource,
      settings: {
        parameter: displayedParam,
        multiplier: displayedFactor,
      },
      fullTable: {
        path: 'data/comparison-trajectories.csv',
        label: 'Complete comparison trajectories',
        description: 'Base and modified observable values aligned by time.',
        rows: mergedData,
        headers: allHeaders,
      },
      fullAdditionalArtifacts: [differenceArtifact],
      currentTable: currentHeaders.length > 1 ? {
        path: 'data/current-view.csv',
        label: 'Current comparison view',
        description: 'The currently visible base and modified series.',
        rows: currentRows,
        headers: currentHeaders,
      } : undefined,
    });
  }, [
    allHeaders,
    baseResults,
    comparisonModelSource,
    comparisonResults,
    differenceArtifact,
    displayedFactor,
    displayedParam,
    mergedData,
    visibleObservables,
  ]);

  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span className="flex items-center gap-1.5 px-2 py-1 bg-slate-50 dark:bg-slate-800 rounded border border-slate-100 dark:border-slate-700">
            <span className="w-6 h-0.5 bg-slate-400" aria-hidden="true" />
            <span className="text-slate-600 dark:text-slate-300 font-medium whitespace-nowrap">Base Model</span>
          </span>
          <span className="flex items-center gap-1.5 px-2 py-1 bg-slate-50 dark:bg-slate-800 rounded border border-slate-100 dark:border-slate-700">
            <span className="w-6 h-0.5 bg-slate-400 border-dashed" style={{ borderBottom: '2px dashed' }} aria-hidden="true" />
            <span className="text-slate-600 dark:text-slate-300 font-medium whitespace-nowrap">
              Modified ({displayedParam} × {displayedFactor}×)
            </span>
          </span>
          {controlsOutOfSync && (
            <span role="status" className="text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 px-2 py-1 rounded">
              Settings changed — click Compare to update plot.
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {exportDescriptor && visibleObservables.size === 0 && (
            <span role="status" className="text-xs text-slate-600 dark:text-slate-300">
              Show a series to export the current view, or choose Full result.
            </span>
          )}
          {exportDescriptor && <ResultsExportControl descriptor={exportDescriptor} className="px-3 py-1.5 text-xs" />}
        </div>
      </div>

      <div className="h-[450px] w-full">
        <TimeSeriesChart
          data={mergedData}
          series={chartSeries}
          visibleSeries={visibleObservables}
          onSeriesToggle={onToggleObservable}
          onSeriesIsolate={onIsolateObservable}
          yAxisLabel="Concentration"
          animationDuration={1500}
        />
      </div>
    </div>
  );
};

export default ComparisonResultsView;

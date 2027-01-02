import React, { useMemo } from 'react';
import {
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { ResultsExportControl } from '../ResultsExportDialog';
import {
  createStructuredAnalysisResultsExportDescriptor,
  createTextArtifact,
} from '../../services/resultsExport';
import { toCsvTable } from '../../src/utils/download';
import { CHART_COLORS } from '../../src/utils/chartColors';
import {
  CHART_GRID,
  CHART_AXIS_LINE,
  CHART_TICK_LINE,
  CHART_TICK,
  CHART_AXIS_LABEL_STYLE,
  CHART_TOOLTIP_CURSOR,
  CHART_LINE_WIDTH,
} from '../../src/utils/chartStyle';
import { formatValue } from '../../src/utils/formatValue';

export interface ContinuationPointUI {
  parameterValue: number;
  steadyState: number;
  stable: boolean;
  branchId: number;
  y?: number[];
}

export interface BifurcationPointUI {
  parameterValue: number;
  type: 'saddle-node' | 'hopf' | 'hopf-supercritical' | 'hopf-subcritical' | 'transcritical' | 'pitchfork' | 'hysteresis';
  frequency?: number;
  ruleContributions?: Array<{ ruleName: string; contribution: number; mechanism: string }>;
}

export interface ContinuationResultUI {
  points: ContinuationPointUI[];
  bifurcations: BifurcationPointUI[];
  branches: number;
  parameterName: string;
  observableName: string;
  startValue: number;
  endValue: number;
  maxSteps: number;
  hasHopf: boolean;
  hasBistability: boolean;
  conservationLawsCount: number;
}

interface BifurcationTooltipPayloadEntry {
  name?: string;
  value?: number | string;
  color?: string;
  payload?: { parameterValue?: number; steadyState?: number; type?: string };
}

interface BifurcationTooltipProps {
  active?: boolean;
  payload?: BifurcationTooltipPayloadEntry[];
  parameterName: string;
  observableLabel: string;
}

const BifurcationTooltip: React.FC<BifurcationTooltipProps> = ({
  active,
  payload,
  parameterName,
  observableLabel,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const firstPayload = payload[0]?.payload;
  const paramVal = firstPayload?.parameterValue;
  const steadyVal = firstPayload?.steadyState;
  const bifType = firstPayload?.type;

  return (
    <div
      data-testid="bifurcation-chart-tooltip"
      className="rounded-md border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-800/95 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 shadow-lg"
    >
      {typeof paramVal === 'number' && (
        <div className="mb-1 font-mono font-semibold text-slate-900 dark:text-slate-100">
          {parameterName} = {paramVal.toPrecision(4)}
        </div>
      )}
      {typeof steadyVal === 'number' && (
        <div className="flex items-center justify-between gap-3">
          <span className="text-slate-600 dark:text-slate-300">{observableLabel}:</span>
          <span className="font-mono font-medium text-slate-900 dark:text-slate-100">{steadyVal.toPrecision(4)}</span>
        </div>
      )}
      {bifType && (
        <div className="mt-1 text-[11px] font-medium capitalize text-amber-800 dark:text-amber-300">
          Bifurcation: {bifType.replace(/-/g, ' ')}
        </div>
      )}
    </div>
  );
};

interface BifurcationResultsViewProps {
  continuationResult: ContinuationResultUI;
  selectedSpecies1: string;
  completedModelSource: string | null;
  selectedBifurcation: BifurcationPointUI | null;
  onSelectBifurcation: (bp: BifurcationPointUI | null) => void;
}

const BifurcationResultsView: React.FC<BifurcationResultsViewProps> = ({
  continuationResult,
  selectedSpecies1,
  completedModelSource,
  selectedBifurcation,
  onSelectBifurcation,
}) => {
  const forwardStablePoints = useMemo(
    () => continuationResult.points.filter((p) => p.stable && p.branchId === 0),
    [continuationResult],
  );
  const reverseStablePoints = useMemo(
    () => continuationResult.points.filter((p) => p.stable && p.branchId === 1),
    [continuationResult],
  );
  const unstablePoints = useMemo(
    () => continuationResult.points.filter((p) => !p.stable),
    [continuationResult],
  );
  const bifurcationMarkers = useMemo(() => {
    const allPoints = continuationResult.points;
    return continuationResult.bifurcations.map((b) => ({
      parameterValue: b.parameterValue,
      steadyState: allPoints.length > 0
        ? allPoints.reduce((closest, p) =>
            Math.abs(p.parameterValue - b.parameterValue) < Math.abs(closest.parameterValue - b.parameterValue)
              ? p
              : closest,
          ).steadyState
        : 0,
      type: b.type,
    }));
  }, [continuationResult]);

  const exportDescriptor = useMemo(() => {
    const branchRows = continuationResult.points.map((point) => ({
      parameter: point.parameterValue,
      steady_state: point.steadyState,
      stable: point.stable,
      branch: point.branchId,
    }));
    const bifurcationRows = continuationResult.bifurcations.map((point) => ({
      parameter: point.parameterValue,
      type: point.type,
      frequency: point.frequency ?? '',
    }));
    const fullAdditionalArtifacts = bifurcationRows.length > 0
      ? [createTextArtifact({
          id: 'bifurcation-points',
          label: 'Detected bifurcation points',
          kind: 'analysis',
          description: 'Special parameter values detected during continuation.',
          format: { value: 'csv', label: 'CSV' },
          path: 'analysis/bifurcation-points.csv',
          mimeType: 'text/csv',
          selectedByDefault: true,
          estimatedBytes: bifurcationRows.length * 64,
          build: () => toCsvTable(bifurcationRows, ['parameter', 'type', 'frequency']),
        })]
      : [];

    const headers = ['parameter', 'steady_state', 'stable', 'branch'];
    return createStructuredAnalysisResultsExportDescriptor({
      analysisType: 'Bifurcation analysis',
      filenamePrefix: 'bifurcation',
      result: { continuation: continuationResult },
      resultFileName: 'bifurcation-result',
      resultLabel: 'Continuation result',
      resultDescription: 'Numerical continuation branch values and detected special points.',
      modelSource: completedModelSource,
      settings: {
        continuationParameter: continuationResult.parameterName,
        observable: continuationResult.observableName,
        startValue: continuationResult.startValue,
        endValue: continuationResult.endValue,
        maxSteps: continuationResult.maxSteps,
      },
      fullTable: {
        path: 'data/continuation-branches.csv',
        label: 'Continuation branch table',
        description: 'Steady-state values and stability for every evaluated continuation point.',
        rows: branchRows,
        headers,
      },
      fullAdditionalArtifacts,
      currentTable: {
        path: 'data/current-view.csv',
        label: 'Current continuation view',
        description: 'The branch values currently displayed in the bifurcation diagram.',
        rows: branchRows,
        headers,
      },
    });
  }, [completedModelSource, continuationResult]);

  const observableLabel = continuationResult.observableName || selectedSpecies1 || 'Concentration';

  return (
    <>
      <Card className="p-4 flex flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2 shrink-0">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            Bifurcation Diagram — {continuationResult.parameterName}
            {continuationResult.bifurcations.length > 0 && (
              <span className="ml-2 text-xs font-normal text-amber-800 dark:text-amber-300">
                {continuationResult.bifurcations.length} bifurcation(s) detected
              </span>
            )}
          </h3>
          <ResultsExportControl descriptor={exportDescriptor} className="px-3 py-1.5 text-xs" />
        </div>
        {continuationResult.bifurcations.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-2 shrink-0">
            {continuationResult.bifurcations.map((bp, idx) => (
              <button
                key={`${bp.type}-${bp.parameterValue}-${idx}`}
                type="button"
                onClick={() => onSelectBifurcation(bp)}
                className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-700 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors"
              >
                <span>{bp.type}</span>
                <span className="font-mono">@ {formatValue(bp.parameterValue)}</span>
                {typeof bp.frequency === 'number' && bp.frequency > 0 && (
                  <span className="font-mono opacity-80">(ω={formatValue(bp.frequency)})</span>
                )}
              </button>
            ))}
          </div>
        )}
        {continuationResult.conservationLawsCount > 0 &&
          !continuationResult.hasBistability &&
          continuationResult.bifurcations.some((b) => b.type === 'saddle-node') && (
            <div
              role="status"
              className="mb-2 rounded-md border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 px-3 py-2 text-xs text-amber-800 dark:text-amber-300 shrink-0"
            >
              Caution: This model has {continuationResult.conservationLawsCount} conservation law(s) and no detected hysteresis.
              Zero eigenvalues from conserved moieties can trigger spurious saddle-node flags in the unreduced Jacobian.
            </div>
          )}
        {continuationResult.hasHopf && (
          <div
            role="status"
            className="mb-2 rounded-md border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-900/20 px-3 py-2 text-xs text-sky-800 dark:text-sky-300 shrink-0"
          >
            Hopf bifurcation detected: dashed points beyond the Hopf threshold reflect oscillatory ODE endpoints rather than stable equilibria.
          </div>
        )}
        <div className="w-full text-slate-700 dark:text-slate-200" style={{ height: 300 }}>
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 5, right: 20, bottom: 30, left: 20 }}>
              <CartesianGrid {...CHART_GRID} />
              <XAxis
                dataKey="parameterValue"
                type="number"
                name={continuationResult.parameterName}
                axisLine={CHART_AXIS_LINE}
                tickLine={CHART_TICK_LINE}
                tick={CHART_TICK}
                label={{ value: continuationResult.parameterName, position: 'insideBottom', offset: -10, ...CHART_AXIS_LABEL_STYLE }}
                tickFormatter={(v: number) => formatValue(v)}
              />
              <YAxis
                dataKey="steadyState"
                type="number"
                name="Concentration"
                axisLine={CHART_AXIS_LINE}
                tickLine={CHART_TICK_LINE}
                tick={CHART_TICK}
                label={{ value: observableLabel, angle: -90, position: 'insideLeft', offset: 10, ...CHART_AXIS_LABEL_STYLE, style: { textAnchor: 'middle' } }}
                tickFormatter={(v: number) => formatValue(v)}
              />
              <Tooltip
                cursor={CHART_TOOLTIP_CURSOR}
                content={
                  <BifurcationTooltip
                    parameterName={continuationResult.parameterName}
                    observableLabel={observableLabel}
                  />
                }
              />
              <Scatter
                name="Forward Branch"
                data={forwardStablePoints}
                fill={CHART_COLORS[0]}
                line={{ stroke: CHART_COLORS[0], strokeWidth: CHART_LINE_WIDTH }}
                lineType="joint"
                shape="circle"
                legendType="circle"
                isAnimationActive={false}
              />
              {reverseStablePoints.length > 0 && (
                <Scatter
                  name="Reverse Branch"
                  data={reverseStablePoints}
                  fill={CHART_COLORS[2]}
                  line={{ stroke: CHART_COLORS[2], strokeWidth: CHART_LINE_WIDTH }}
                  lineType="joint"
                  shape="circle"
                  legendType="circle"
                  isAnimationActive={false}
                />
              )}
              <Scatter
                name="Unstable / Oscillatory"
                data={unstablePoints}
                fill="none"
                stroke={CHART_COLORS[1]}
                line={{ stroke: CHART_COLORS[1], strokeWidth: CHART_LINE_WIDTH, strokeDasharray: '5 5' }}
                lineType="joint"
                shape="circle"
                legendType="circle"
                isAnimationActive={false}
              />
              <Scatter
                name="Bifurcation"
                data={bifurcationMarkers}
                fill={CHART_COLORS[5]}
                shape="diamond"
                legendType="diamond"
                isAnimationActive={false}
                onClick={(data: unknown) => {
                  const parameterValue =
                    typeof data === 'object' && data !== null && 'parameterValue' in data
                      ? Number((data as { parameterValue: unknown }).parameterValue)
                      : Number.NaN;
                  if (!Number.isFinite(parameterValue)) return;
                  const bp = continuationResult.bifurcations.find(
                    (b) => Math.abs(b.parameterValue - parameterValue) < 1e-10,
                  );
                  if (bp) onSelectBifurcation(bp);
                }}
              />
            </ScatterChart>
          </ResponsiveContainer>
        </div>
        <div className="flex flex-wrap justify-center items-center gap-x-4 gap-y-1 pt-2 pb-1 border-t border-slate-100 dark:border-slate-800/20 shrink-0">
          <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
            <span className="inline-block w-4 h-0.5" style={{ backgroundColor: CHART_COLORS[0] }} aria-hidden="true" /> Forward
          </span>
          {reverseStablePoints.length > 0 && (
            <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
              <span className="inline-block w-4 h-0.5" style={{ backgroundColor: CHART_COLORS[2] }} aria-hidden="true" /> Reverse (Hysteresis)
            </span>
          )}
          <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
            <span className="inline-block w-4 h-0.5 border-t-2 border-dashed" style={{ borderColor: CHART_COLORS[1], borderTopWidth: 2 }} aria-hidden="true" /> Unstable / Oscillatory
          </span>
          <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
            <span className="inline-block w-3 h-3" style={{ backgroundColor: CHART_COLORS[5], clipPath: 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)' }} aria-hidden="true" /> Bifurcation
          </span>
        </div>
      </Card>

      {selectedBifurcation && (
        <Card className="p-4 shrink-0">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100 mb-2">
            Bifurcation Attribution
          </h3>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-xs text-slate-600 dark:text-slate-300">Type</p>
              <p className="font-medium text-sm capitalize">
                {selectedBifurcation.type.replace(/-/g, ' ')}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-600 dark:text-slate-300">Parameter Value</p>
              <p className="font-medium text-sm">{selectedBifurcation.parameterValue.toPrecision(4)}</p>
            </div>
            {selectedBifurcation.frequency && (
              <div>
                <p className="text-xs text-slate-600 dark:text-slate-300">Oscillation Frequency</p>
                <p className="font-medium text-sm">{selectedBifurcation.frequency.toPrecision(4)}</p>
              </div>
            )}
          </div>
          {selectedBifurcation.ruleContributions && selectedBifurcation.ruleContributions.length > 0 && (
            <div className="mt-3">
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300 mb-2">
                Rule Contributions to Critical Eigenvalue
              </p>
              <div className="space-y-1">
                {selectedBifurcation.ruleContributions.map((rc, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <div
                      className="h-3 rounded"
                      style={{
                        width: `${Math.max(5, rc.contribution * 100)}%`,
                        backgroundColor: CHART_COLORS[i % CHART_COLORS.length],
                      }}
                    />
                    <span className="text-xs text-slate-600 dark:text-slate-300 truncate flex-1">
                      {rc.ruleName || rc.mechanism}
                    </span>
                    <span className="text-xs font-mono text-slate-600 dark:text-slate-300">
                      {(rc.contribution * 100).toFixed(1)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
          <Button
            variant="secondary"
            className="mt-3"
            onClick={() => onSelectBifurcation(null)}
          >
            Close
          </Button>
        </Card>
      )}
    </>
  );
};

export default BifurcationResultsView;

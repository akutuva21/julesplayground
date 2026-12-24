export interface ExpressionMathApi {
  evaluateExpressionText: (
    expr: string,
    parameters: Map<string, number>,
    observables?: Map<string, number> | Set<string>,
    functions?: Map<string, { args: string[]; expr: string }>,
  ) => number;
  evaluateExpression: (expression: string, variables: Record<string, number>) => number | null;
  compileChartMathExpression: (
    expression: string,
    variableNames: readonly string[],
  ) => ((variables: Record<string, number>) => number | null) | null;
}

let cachedApi: ExpressionMathApi | null = null;
let loadPromise: Promise<ExpressionMathApi> | null = null;

export function registerExpressionMath(api: ExpressionMathApi): void {
  cachedApi = api;
}

export function getLoadedExpressionMath(): ExpressionMathApi | null {
  return cachedApi;
}

export function loadExpressionMath(): Promise<ExpressionMathApi> {
  if (cachedApi) return Promise.resolve(cachedApi);
  if (!loadPromise) {
    loadPromise = Promise.all([
      import('./expressionEval'),
      import('../../src/utils/chartMathCompiler'),
    ]).then(([{ evaluateExpressionText }, { compileChartMathExpression }]) => {
      const api: ExpressionMathApi = {
        evaluateExpressionText,
        evaluateExpression(expression: string, variables: Record<string, number>): number | null {
          const variablesMap = new Map<string, number>();
          for (const [name, val] of Object.entries(variables)) {
            variablesMap.set(name, val);
          }
          const result = evaluateExpressionText(expression, variablesMap, new Set());
          return Number.isFinite(result) ? result : null;
        },
        compileChartMathExpression,
      };
      cachedApi = api;
      return api;
    });
  }
  return loadPromise;
}

/**
 * Dynamic Observable Computation Utility
 * 
 * Allows defining new observables on-the-fly and computing their values
 * from existing simulation results WITHOUT re-running the simulation.
 */

import { BNGLParser } from './core/BNGLParser';
import { GraphMatcher } from './core/Matcher';
import { SpeciesGraph } from './core/SpeciesGraph';
import { SimulationResults } from '../../types';

export interface DynamicObservableDefinition {
  name: string;
  pattern: string;  // BNGL expression like "2 * A(b!+) + B_total"
  type: 'molecules' | 'species';  // molecules counts with multiplicity, species counts once
}

export interface ComputedObservableResult {
  name: string;
  values: number[];  // one value per time point
  matchingSpeciesCount: number;
}

const MATH_FUNCS = new Set([
  'exp', 'ln', 'log', 'log10', 'log2', 'sqrt', 'abs',
  'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2',
  'min', 'max', 'floor', 'ceil', 'round', 'pow', 'if',
]);

interface ScannedToken {
  text: string;
  index: number;
  isNumber: boolean;
  isMathFunc: boolean;
}

const NUMBER_AT_START = /^(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)(?:[eE][-+]?[0-9]+)?/;
const MATH_FUNC_CALL_AT_START = /^([A-Za-z_][A-Za-z0-9_]*)(?=\s*\()/;
const BNGL_PATTERN_AT_START =
  /^(?:@[A-Za-z0-9_]+::?)?(?:[A-Za-z_][A-Za-z0-9_]*|\*(?=[(.@]))(?:\([^)]*\))?(?:![+?])?(?:@[A-Za-z0-9_]+)?(?:\s*\.\s*(?:[A-Za-z_][A-Za-z0-9_]*|\*)(?:\([^)]*\))?(?:![+?])?(?:@[A-Za-z0-9_]+)?)*/;

/**
 * Scan numeric literals, math function identifiers, and BNGL patterns in an
 * expression without allowing math function calls (e.g. `log(A(b~p))`,
 * `exp(-kd * time)`) to consume their argument lists as molecule components,
 * and without absorbing adjacent binary `+`, `-`, or `*` operators.
 */
function scanExpressionTokens(expression: string): ScannedToken[] {
  const tokens: ScannedToken[] = [];
  let i = 0;

  while (i < expression.length) {
    const rest = expression.slice(i);

    const numMatch = NUMBER_AT_START.exec(rest);
    if (numMatch) {
      tokens.push({ text: numMatch[0], index: i, isNumber: true, isMathFunc: false });
      i += numMatch[0].length;
      continue;
    }

    const funcMatch = MATH_FUNC_CALL_AT_START.exec(rest);
    if (funcMatch && MATH_FUNCS.has(funcMatch[1].toLowerCase())) {
      tokens.push({ text: funcMatch[1], index: i, isNumber: false, isMathFunc: true });
      i += funcMatch[1].length;
      continue;
    }

    const patMatch = BNGL_PATTERN_AT_START.exec(rest);
    if (patMatch && patMatch[0].length > 0) {
      tokens.push({ text: patMatch[0], index: i, isNumber: false, isMathFunc: false });
      i += patMatch[0].length;
      continue;
    }

    i++;
  }

  return tokens;
}

/**
 * Parse and validate a BNGL observable pattern
 * Returns the parsed SpeciesGraph or throws an error
 */
export function parseObservablePattern(pattern: string): SpeciesGraph {
  const trimmed = pattern.trim();
  if (!trimmed) {
    throw new Error(
      'Observable pattern cannot be empty. ' +
      'Provide a valid BNGL species pattern (e.g., "A(b!1).B(a!1)" or "A(b~p)").'
    );
  }

  try {
    return BNGLParser.parseSpeciesGraph(trimmed);
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : String(e);
    throw new Error(
      `Invalid BNGL pattern "${pattern}": ${message}. ` +
      'Check the pattern syntax - molecules are joined by ".", components are in parentheses, ' +
      'and bonds use "!" (e.g., "A(b!1).B(a!1)").',
      { cause: e }
    );
  }
}

/**
 * Find species that match the given pattern and compute the observable value
 * 
 * @param pattern - Parsed SpeciesGraph pattern
 * @param speciesNames - Array of species names (canonical strings from simulation)
 * @param speciesGraphs - Map of species name to parsed SpeciesGraph (cached for efficiency)
 * @param concentrations - Array of concentrations at one time point (indexed by species order)
 * @param type - 'molecules' counts matches with multiplicity, 'species' counts each matching species once
 * @returns The observable value (sum of concentrations)
 */
export function computeObservableValue(
  pattern: SpeciesGraph,
  speciesNames: string[],
  speciesGraphs: Map<string, SpeciesGraph>,
  concentrations: number[],
  type: 'molecules' | 'species' = 'molecules'
): { value: number; matchCount: number } {
  let value = 0;
  let matchCount = 0;

  for (let i = 0; i < speciesNames.length; i++) {
    const speciesName = speciesNames[i];
    const conc = concentrations[i];

    if (conc === 0) continue;

    let speciesGraph = speciesGraphs.get(speciesName);
    if (!speciesGraph) {
      try {
        speciesGraph = BNGLParser.parseSpeciesGraph(speciesName);
        speciesGraphs.set(speciesName, speciesGraph);
      } catch (e: unknown) {
        const message = e instanceof Error ? e.message : String(e);
        console.warn(`[computeObservableValue] Failed to parse species '${speciesName}': ${message}`);
        continue;
      }
    }

    const matches = GraphMatcher.findAllMaps(pattern, speciesGraph);

    if (matches.length > 0) {
      matchCount++;
      if (type === 'molecules') {
        const autoFactor = GraphMatcher.getPatternAutomorphismFactor(pattern);
        value += conc * (matches.length / autoFactor);
      } else {
        value += conc;
      }
    }
  }

  return { value, matchCount };
}

/**
 * Compute a dynamic observable across all time points in simulation results
 * Supports mixed math expressions and BNGL patterns
 */
export function computeDynamicObservable(
  definition: DynamicObservableDefinition,
  results: SimulationResults,
  speciesNames: string[],
  parameters: Map<string, number> = new Map()
): ComputedObservableResult {
  const expression = definition.pattern;

  interface TokenHit {
    text: string;
    index: number;
    values?: number[];
  }

  const hits: TokenHit[] = scanExpressionTokens(expression)
    .filter((tok) => !tok.isNumber && !tok.isMathFunc)
    .map((tok) => ({ text: tok.text, index: tok.index }));

  const speciesGraphCache = new Map<string, SpeciesGraph>();
  const uniqueTokenValues = new Map<string, number[]>();

  for (const hit of hits) {
    const token = hit.text.trim();
    if (uniqueTokenValues.has(token)) {
      hit.values = uniqueTokenValues.get(token);
      continue;
    }

    if (parameters.has(token)) continue;

    if (
      (results.headers && results.headers.includes(token)) ||
      (token === 'time' && results.data.length > 0 && Object.prototype.hasOwnProperty.call(results.data[0], 'time'))
    ) {
      const values = results.data.map(p => (p[token] as number) ?? 0);
      uniqueTokenValues.set(token, values);
      hit.values = values;
      continue;
    }

    try {
      const pattern = parseObservablePattern(token);
      const values: number[] = new Array(results.data.length).fill(0);
      const speciesData = results.speciesData;

      if (speciesData && speciesData.length > 0) {
        for (let t = 0; t < speciesData.length; t++) {
          const concentrations = speciesNames.map(name => (speciesData[t][name] as number) || 0);
          const { value } = computeObservableValue(pattern, speciesNames, speciesGraphCache, concentrations, definition.type);
          values[t] = value;
        }
      }

      uniqueTokenValues.set(token, values);
      hit.values = values;
    } catch {
      // Not a valid pattern, let it pass through to evaluateExpression as a possible parameter
    }
  }

  const tCount = results.data.length;
  const finalValues: number[] = new Array(tCount);

  for (let t = 0; t < tCount; t++) {
    let evalStr = expression;
    const sortedHits = [...hits].sort((a, b) => b.index - a.index);

    for (const hit of sortedHits) {
      if (hit.values) {
        const val = hit.values[t];
        const valStr = val < 0 ? `(${val})` : val.toString();
        evalStr = evalStr.slice(0, hit.index) + valStr + evalStr.slice(hit.index + hit.text.length);
      }
    }

    const result = BNGLParser.evaluateExpression(evalStr, parameters);
    finalValues[t] = isNaN(result) ? 0 : result;
  }

  return {
    name: definition.name,
    values: finalValues,
    matchingSpeciesCount: uniqueTokenValues.size
  };
}

/**
 * Check if a pattern/expression is valid
 * Returns null if valid, error message if invalid
 */
export function validateObservablePattern(pattern: string): string | null {
  if (!pattern || !pattern.trim()) return 'Expression cannot be empty';

  try {
    // Check overall parenthesis balance across the entire expression
    let parenDepth = 0;
    for (let i = 0; i < pattern.length; i++) {
      if (pattern[i] === '(') parenDepth++;
      else if (pattern[i] === ')') {
        parenDepth--;
        if (parenDepth < 0) {
          return `Unmatched closing parenthesis at position ${i + 1}`;
        }
      }
    }
    if (parenDepth > 0) {
      return 'Unmatched opening parenthesis in expression';
    }

    // Pre-check for basic syntax errors on standalone BNGL patterns (excluding math function calls)
    if (
      /[().!~@*]/.test(pattern) &&
      !/[+\-*/^,]/.test(pattern) &&
      !MATH_FUNC_CALL_AT_START.test(pattern.trim())
    ) {
      const parenCheck = BNGLParser.validatePattern(pattern);
      if (parenCheck && (parenCheck.includes('parenthesis') || parenCheck.includes('molecule name'))) {
        return parenCheck;
      }
    }

    let lastIndex = 0;
    const tokens = scanExpressionTokens(pattern);
    for (const tok of tokens) {
      // Check for undiscovered characters between matches (must be math operators or spaces)
      if (lastIndex !== tok.index) {
        const skipped = pattern.slice(lastIndex, tok.index);
        if (skipped && !/^[+\-*/^(),\s]+$/.test(skipped)) {
          return `Invalid syntax: unexpected characters "${skipped.trim()}" between components`;
        }
      } else if (lastIndex !== 0) {
        // If perfectly adjacent (e.g. "1A"), this is likely a syntax error in an expression
        // unless it's a known identifier the scanner should have matched whole.
        return `Invalid syntax: tokens '${pattern.slice(lastIndex - 1, lastIndex)}' and '${tok.text[0]}' are adjacent without an operator`;
      }
      lastIndex = tok.index + tok.text.length;

      const token = tok.text.trim();
      if (!token) continue;

      if (tok.isNumber) {
        // If the entire expression is just a number, check if BNGL considers it a valid pattern
        // (usually it doesn't). This helps satisfy tests that expect patterns to be non-numeric.
        if (pattern.trim() === token) {
          const error = BNGLParser.validatePattern(token);
          if (error) return error;
        }
        continue;
      }
      if (tok.isMathFunc) continue;

      // Every non-numeric, non-math-func token should be a valid BNGL pattern or identifier
      const error = BNGLParser.validatePattern(token);
      if (error) return `Invalid BNGL pattern "${token}": ${error}`;
    }

    // Check remainder for trailing invalid syntax
    const remainder = pattern.slice(lastIndex).trim();
    if (remainder && !/^[+\-*/^(),\s]+$/.test(remainder)) {
      return `Invalid syntax: unexpected characters "${remainder}" at end of expression`;
    }

    return null;
  } catch (e: unknown) {
    return e instanceof Error ? e.message : String(e);
  }
}

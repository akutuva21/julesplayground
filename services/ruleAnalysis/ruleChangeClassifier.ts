import type { ReactionRule } from '../../types';
import {
  extractBonds,
  parseSpeciesGraphs,
  detectStateChanges as detectStateChangesUtil,
  detectCompartmentChanges as detectCompartmentChangesUtil,
} from '../visualization/speciesGraphUtils';
import type { BondInfo } from '../visualization/speciesGraphUtils';
import {
  RuleChangeSummary,
  RuleKind,
  Reversibility,
  BondChange,
  StateChange,
  CompartmentChange,
  ComplexChangeType,
  SynthDegChange,
} from './ruleChangeTypes';

interface ClassifierOptions {
  ruleId?: string;
  ruleName?: string;
}

export function classifyRuleChanges(rule: ReactionRule, opts: ClassifierOptions = {}): RuleChangeSummary {
  const reversibility: Reversibility = rule.isBidirectional ? 'reversible' : 'irreversible';
  const ruleId = opts.ruleId ?? rule.name ?? 'unnamed_rule';
  const ruleName = opts.ruleName ?? rule.name ?? ruleId;

  const reactantGraphs = parseSpeciesGraphs(rule.reactants);
  const productGraphs = parseSpeciesGraphs(rule.products);

  const bondChanges = buildBondChanges(reactantGraphs, productGraphs, reversibility);
  const stateChanges = buildStateChanges(reactantGraphs, productGraphs, reversibility);
  const compartmentChanges = buildCompartmentChanges(reactantGraphs, productGraphs, reversibility);
  const synthDegChanges = detectSynthDeg(rule);
  const complexChange = classifyComplexChange(rule, reversibility);
  const kind = decideRuleKind(bondChanges, stateChanges, compartmentChanges, synthDegChanges, complexChange);

  return {
    ruleId,
    ruleName,
    kind,
    reversibility,
    bondChanges,
    stateChanges,
    compartmentChanges,
    complexChange,
    synthDegChanges,
  };
}

const buildBondChanges = (
  reactantGraphs: ReturnType<typeof parseSpeciesGraphs>,
  productGraphs: ReturnType<typeof parseSpeciesGraphs>,
  reversibility: Reversibility
): BondChange[] => {
  const reactantBonds = extractBonds(reactantGraphs);
  const productBonds = extractBonds(productGraphs);
  const changes: BondChange[] = [];

  productBonds.forEach((bondInfo, key) => {
    if (!reactantBonds.has(key)) {
      collectBondEndpoints(bondInfo).forEach((entry) => {
        changes.push({
          molecule: entry.molecule,
          site: entry.site,
          change: 'added',
          reversibility,
        });
      });
    }
  });

  reactantBonds.forEach((bondInfo, key) => {
    if (!productBonds.has(key)) {
      collectBondEndpoints(bondInfo).forEach((entry) => {
        changes.push({
          molecule: entry.molecule,
          site: entry.site,
          change: 'removed',
          reversibility,
        });
      });
    }
  });

  return changes;
};

const collectBondEndpoints = (bondInfo: BondInfo) => [
  { molecule: bondInfo.mol1, site: bondInfo.comp1 },
  { molecule: bondInfo.mol2, site: bondInfo.comp2 },
];

const buildStateChanges = (
  reactantGraphs: ReturnType<typeof parseSpeciesGraphs>,
  productGraphs: ReturnType<typeof parseSpeciesGraphs>,
  reversibility: Reversibility
): StateChange[] => {
  // Use the new positional state change detection
  const detectedChanges = detectStateChangesUtil(reactantGraphs, productGraphs);
  
  return detectedChanges.map((change) => ({
    molecule: change.molecule,
    site: change.component,
    fromState: change.fromState,
    toState: change.toState,
    reversibility,
  }));
};

const buildCompartmentChanges = (
  reactantGraphs: ReturnType<typeof parseSpeciesGraphs>,
  productGraphs: ReturnType<typeof parseSpeciesGraphs>,
  reversibility: Reversibility
): CompartmentChange[] => {
  return detectCompartmentChangesUtil(reactantGraphs, productGraphs).map((change) => ({
    molecule: change.molecule,
    fromCompartment: change.fromCompartment,
    toCompartment: change.toCompartment,
    reversibility,
  }));
};

const nonNullPatterns = (patterns: string[]): string[] =>
  patterns.map((p) => p.trim()).filter((p) => p.length > 0 && p !== '0');

const detectSynthDeg = (rule: ReactionRule): SynthDegChange[] => {
  const changes: SynthDegChange[] = [];
  const reactants = nonNullPatterns(rule.reactants);
  const products = nonNullPatterns(rule.products);

  if (reactants.length === 0 && products.length > 0) {
    products.forEach((product) => {
      changes.push({
        molecule: product,
        fullPattern: patternToString(products),
        change: 'synthesized',
      });
    });
  }

  if (products.length === 0 && reactants.length > 0) {
    reactants.forEach((reactant) => {
      changes.push({
        molecule: reactant,
        fullPattern: patternToString(reactants),
        change: 'degraded',
      });
    });
  }

  return changes;
};

const classifyComplexChange = (rule: ReactionRule, reversibility: Reversibility): ComplexChangeType => {
  const lhs = nonNullPatterns(rule.reactants).length;
  const rhs = nonNullPatterns(rule.products).length;

  // Synthesis (0 -> X) and degradation (X -> 0) create or remove molecules rather than
  // associating or dissociating existing complexes.
  if (lhs === 0 || rhs === 0) {
    return 'no_change_complex';
  }

  if (lhs === rhs) {
    return lhs <= 1 ? 'no_change_complex' : 'no_change_separate';
  }

  if (rhs > lhs) {
    return reversibility === 'reversible' ? 'dissoc_rev' : 'dissoc_nonrev';
  }

  if (rhs < lhs) {
    return reversibility === 'reversible' ? 'assoc_rev' : 'assoc_nonrev';
  }

  return 'no_change_separate';
};

const decideRuleKind = (
  bondChanges: BondChange[],
  stateChanges: StateChange[],
  compartmentChanges: CompartmentChange[],
  synthDeg: SynthDegChange[],
  complexChange: ComplexChangeType
): RuleKind => {
  const hasBond = bondChanges.length > 0;
  const hasState = stateChanges.length > 0;
  const hasCompartment = compartmentChanges.length > 0;
  const hasSynth = synthDeg.some((ch) => ch.change === 'synthesized');
  const hasDeg = synthDeg.some((ch) => ch.change === 'degraded');

  if (hasSynth && !hasDeg && !hasBond && !hasState && !hasCompartment) return 'synthesis';
  if (hasDeg && !hasSynth && !hasBond && !hasState && !hasCompartment) return 'degradation';

  if (complexChange === 'assoc_nonrev' || complexChange === 'assoc_rev') return 'association';
  if (complexChange === 'dissoc_nonrev' || complexChange === 'dissoc_rev') return 'dissociation';

  if (!hasBond && !hasState && !hasSynth && !hasDeg && hasCompartment) return 'translocation';
  if (!hasBond && hasState && !hasSynth && !hasDeg && !hasCompartment) return 'pure_state_change';
  if (hasBond && !hasState && !hasSynth && !hasDeg && !hasCompartment) return 'pure_binding';
  if (hasBond && hasState && !hasSynth && !hasDeg && !hasCompartment) return 'binding_and_state_change';
  return 'mixed';
};

const patternToString = (patterns: string[]): string => {
  if (patterns.length === 0) {
    return '0';
  }
  return patterns.join(' + ');
};

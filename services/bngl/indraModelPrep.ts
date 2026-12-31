/**
 * indraModelPrep.ts — post-assembly BNGL model-text preparation.
 *
 * After INDRA assembles a model, the BNGL text often lacks observables and
 * run actions. These helpers add sensible defaults and provide the small
 * text checks they rely on using a lightweight block parser (avoiding pulling
 * the full BNGL regex/action parser into the INDRA bundle).
 */

const LINE_SPLIT_REGEX = /\r?\n/;
const NUMERIC_LITERAL_REGEX = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;

interface ParsedMoleculeType {
  name: string;
  components: string[];
}

interface ParsedSeedSpecies {
  name: string;
  initialExpression?: string;
}

function getBlockContent(blockName: string, sourceCode: string): string {
  const escapedBlock = blockName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const beginPattern = new RegExp(`^\\s*begin\\s+${escapedBlock}\\b`, 'i');
  const endPattern = new RegExp(`^\\s*end\\s+${escapedBlock}\\b`, 'i');

  const lines = sourceCode.split(LINE_SPLIT_REGEX);
  const collected: string[] = [];
  let inBlock = false;

  for (const rawLine of lines) {
    const lineWithoutComments = rawLine.replace(/#.*$/, '').trim();
    if (!inBlock) {
      if (beginPattern.test(lineWithoutComments)) {
        inBlock = true;
      }
      continue;
    }

    if (endPattern.test(lineWithoutComments)) {
      break;
    }

    collected.push(lineWithoutComments);
  }

  return collected.join('\n').trim();
}

function parseMoleculeTypesBlock(code: string): ParsedMoleculeType[] {
  const content = getBlockContent('molecule types', code) || getBlockContent('molecules', code);
  if (!content) return [];

  const moleculeTypes: ParsedMoleculeType[] = [];
  for (const rawLine of content.split(LINE_SPLIT_REGEX)) {
    const cleaned = rawLine.replace(/#.*$/, '').trim();
    if (!cleaned) continue;
    const match = cleaned.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*(?:\(([^)]*)\))?\s*$/);
    if (match) {
      const name = match[1];
      const componentsStr = match[2] || '';
      const components = componentsStr
        ? componentsStr.split(',').map((c) => c.trim()).filter(Boolean)
        : [];
      moleculeTypes.push({ name, components });
    } else {
      moleculeTypes.push({ name: cleaned, components: [] });
    }
  }
  return moleculeTypes;
}

function completeSpeciesName(partial: string, moleculeTypes: readonly ParsedMoleculeType[]): string {
  if (partial.includes('.')) {
    return partial
      .split('.')
      .map((m) => completeSpeciesName(m.trim(), moleculeTypes))
      .join('.');
  }
  let fixedPrefix = '';
  let work = partial;
  const compFixedMatch = work.match(/^(@[A-Za-z0-9_]+::?)(\$)(.+)$/);
  if (compFixedMatch) {
    fixedPrefix = `${compFixedMatch[1]}${compFixedMatch[2]}`;
    work = compFixedMatch[3];
  } else if (work.startsWith('$')) {
    fixedPrefix = '$';
    work = work.slice(1);
  }
  const mm = work.match(/^([A-Za-z0-9_]+)(\(([^)]*)\))?(?:@([A-Za-z0-9_]+))?$/);
  if (!mm) return partial;
  const name = mm[1];
  const specified = (mm[3] || '').trim();
  const compartment = mm[4];
  if (specified) {
    return `${fixedPrefix}${name}(${specified})${compartment ? `@${compartment}` : ''}`;
  }
  const mt = moleculeTypes.find((m) => m.name === name);
  if (!mt) return partial;
  const comps = mt.components.map((c) => {
    const [base, ...states] = c.split('~');
    return states.length ? `${base}~${states[0]}` : base;
  });
  return `${fixedPrefix}${name}(${comps.join(',')})${compartment ? `@${compartment}` : ''}`;
}

function parseSeedSpeciesBlock(
  code: string,
  moleculeTypes: readonly ParsedMoleculeType[],
): ParsedSeedSpecies[] {
  const content = getBlockContent('seed species', code) || getBlockContent('species', code);
  if (!content) return [];

  const seenSpecies = new Map<string, string | undefined>();
  for (const raw of content.split(LINE_SPLIT_REGEX)) {
    const cleaned = raw.replace(/#.*$/, '').trim();
    if (!cleaned) continue;
    const remaining = cleaned.replace(/^\d+\s+/, '').replace(/^\S+:\s+/, '');
    const firstSpace = remaining.search(/\s/);
    if (firstSpace === -1) continue;

    const speciesStr = remaining.slice(0, firstSpace);
    const concentrationStr = remaining.slice(firstSpace).trim();
    if (!speciesStr || !concentrationStr) continue;

    const initialExpression = NUMERIC_LITERAL_REGEX.test(concentrationStr)
      ? undefined
      : concentrationStr;
    if (!seenSpecies.has(speciesStr) || initialExpression !== undefined) {
      seenSpecies.set(speciesStr, initialExpression);
    }
  }

  const species: ParsedSeedSpecies[] = [];
  for (const [rawSpecies, initialExpression] of seenSpecies.entries()) {
    species.push({
      name: completeSpeciesName(rawSpecies, moleculeTypes),
      ...(initialExpression ? { initialExpression } : {}),
    });
  }
  return species;
}

export function sanitizeObservableName(name: string): string {
  const cleaned = name.replace(/[^A-Za-z0-9_]+/g, '_');
  let s = cleaned;
  while (s.startsWith('_')) s = s.slice(1);
  while (s.endsWith('_')) s = s.slice(0, -1);
  const result = s.length > 0 ? s : 'obs';
  return /^[A-Za-z_]/.test(result) ? result : `obs_${result}`;
}

export function insertBeforeEndModel(code: string, insertion: string): string {
  const endModelMatch = /\nend model\b/i;
  if (!endModelMatch.test(code)) {
    return `${code.trimEnd()}\n${insertion}\n`;
  }
  return code.replace(endModelMatch, `\n${insertion}\nend model`);
}

export function hasSimulateAction(code: string): boolean {
  return /\bsimulate(?:_ode|_ssa|_nf|_pla|_rm)?\s*\(/i.test(code);
}

export function hasObservablesBlock(code: string): boolean {
  return /\bbegin observables\b/i.test(code);
}

export function hasGenerateNetworkAction(code: string): boolean {
  return /\bgenerate_network\s*\(/i.test(code);
}

export function ensureDefaultObservables(code: string): string {
  if (!code.trim() || hasObservablesBlock(code)) return code.trimEnd();

  try {
    const moleculeTypes = parseMoleculeTypesBlock(code);
    const speciesList = parseSeedSpeciesBlock(code, moleculeTypes);

    const observableLines: string[] = [];
    const usedNames = new Set<string>();

    for (const moleculeType of moleculeTypes) {
      const observableName = sanitizeObservableName(`${moleculeType.name}_total`);
      usedNames.add(observableName);
      observableLines.push(`  Molecules ${observableName} ${moleculeType.name}()`);
    }

    speciesList.forEach((species, index) => {
      const baseName = sanitizeObservableName(species.initialExpression || `${species.name}_species_${index + 1}`);
      let observableName = baseName;
      let suffix = 2;
      while (usedNames.has(observableName)) {
        observableName = `${baseName}_${suffix}`;
        suffix += 1;
      }
      usedNames.add(observableName);
      observableLines.push(`  Molecules ${observableName} ${species.name}`);
    });

    if (observableLines.length === 0) {
      return code.trimEnd();
    }

    const block = `begin observables\n${observableLines.join('\n')}\nend observables`;
    return insertBeforeEndModel(code.trimEnd(), block);
  } catch {
    return code.trimEnd();
  }
}

export function ensureDefaultActions(code: string): string {
  const trimmed = ensureDefaultObservables(code).trimEnd();
  if (!trimmed) return trimmed;

  const actionLines: string[] = [];
  if (!hasGenerateNetworkAction(trimmed)) {
    actionLines.push('generate_network({overwrite=>1})');
  }
  if (!hasSimulateAction(trimmed)) {
    actionLines.push('simulate({method=>"ode", t_end=>100, n_steps=>100})');
  }

  if (actionLines.length === 0) {
    return trimmed;
  }

  return `${trimmed}\n${actionLines.join('\n')}\n`;
}

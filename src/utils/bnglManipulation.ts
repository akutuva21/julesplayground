export interface Parameter {
  name: string;
  value: number;
  lineIndex: number;
}

const NUMERIC_LITERAL_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
const PARAM_LINE_RE = /^(\s*(?:\d+\s+)?)([A-Za-z_][A-Za-z0-9_]*)(\s*=\s*|\s+)([^#\r\n]+?)(\s*(?:#.*)?)$/;

interface ParsedParamLine {
  prefix: string;
  name: string;
  separator: string;
  rawValue: string;
  suffix: string;
  numericValue: number | null;
}

function matchParameterLine(line: string): ParsedParamLine | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) return null;

  const match = line.match(PARAM_LINE_RE);
  if (!match) return null;

  const [, prefix, name, separator, rawValue, suffix] = match;
  const trimmedValue = rawValue.trim();
  if (!trimmedValue) return null;

  const numericValue = NUMERIC_LITERAL_RE.test(trimmedValue) ? Number(trimmedValue) : null;
  return {
    prefix,
    name,
    separator,
    rawValue: trimmedValue,
    suffix,
    numericValue: numericValue !== null && Number.isFinite(numericValue) ? numericValue : null,
  };
}

function isBeginParametersLine(trimmed: string): boolean {
  return /^begin\s+parameters\b/i.test(trimmed);
}

function isEndParametersLine(trimmed: string): boolean {
  return /^end\s+parameters\b/i.test(trimmed);
}

export function parseParameters(code: string): Parameter[] {
  const lines = code.split(/\r?\n/);
  const parameters: Parameter[] = [];
  let inParamBlock = false;

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (isBeginParametersLine(trimmed)) {
      inParamBlock = true;
      continue;
    }
    if (isEndParametersLine(trimmed)) {
      inParamBlock = false;
      continue;
    }
    if (!inParamBlock) continue;

    const parsed = matchParameterLine(lines[i]);
    if (parsed && parsed.numericValue !== null) {
      parameters.push({ name: parsed.name, value: parsed.numericValue, lineIndex: i });
    }
  }
  return parameters;
}

export function countNonNumericParameters(code: string): number {
  const lines = code.split(/\r?\n/);
  let count = 0;
  let inParamBlock = false;

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (isBeginParametersLine(trimmed)) {
      inParamBlock = true;
      continue;
    }
    if (isEndParametersLine(trimmed)) {
      inParamBlock = false;
      continue;
    }
    if (!inParamBlock) continue;

    const parsed = matchParameterLine(lines[i]);
    if (parsed && parsed.numericValue === null) {
      count += 1;
    }
  }
  return count;
}

export function updateParameterInCode(code: string, param: Parameter, newValue: number): string {
  const lines = code.split(/\r?\n/);
  if (param.lineIndex < 0 || param.lineIndex >= lines.length || !Number.isFinite(newValue)) {
    return code;
  }

  const line = lines[param.lineIndex];
  const parsed = matchParameterLine(line);
  if (!parsed || parsed.name !== param.name || parsed.numericValue === null) {
    return code;
  }

  lines[param.lineIndex] = `${parsed.prefix}${parsed.name}${parsed.separator}${newValue}${parsed.suffix}`;
  return lines.join('\n');
}

export function perturbParameters(code: string, variationPercent: number): string {
  const params = parseParameters(code);
  const lines = code.split(/\r?\n/);

  for (const p of params) {
    const line = lines[p.lineIndex];
    const parsed = matchParameterLine(line);
    if (!parsed || parsed.name !== p.name || parsed.numericValue === null) continue;

    const randomFactor = (Math.random() * 2 - 1) * (variationPercent / 100);
    const perturbedValue = p.value * (1 + randomFactor);
    const formattedValue = Number(perturbedValue.toPrecision(6));
    lines[p.lineIndex] = `${parsed.prefix}${parsed.name}${parsed.separator}${formattedValue}${parsed.suffix}`;
  }

  return lines.join('\n');
}

export function perturbParameterOverrides(params: Record<string, number>, variationPercent: number): Record<string, number> {
  const overrides: Record<string, number> = {};
  const variationFactor = variationPercent / 100;

  for (const name in params) {
    if (Object.prototype.hasOwnProperty.call(params, name)) {
      const val = params[name];
      const randomFactor = (Math.random() * 2 - 1) * variationFactor;
      overrides[name] = val * (1 + randomFactor);
    }
  }

  return overrides;
}

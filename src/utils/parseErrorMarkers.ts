import type { EditorMarker, ValidationWarning } from '../../types';

const BULLET_LINE_RE = /^(?:[•*-]\s*)?Line\s+(\d+)(?::(\d+))?:\s*(.+)$/i;
const ANTLR_LINE_RE = /^line\s+(\d+):(\d+)\s+(.+)$/i;
const INLINE_LINE_RE = /\bline\s+(\d+)(?::(\d+))?(?:\s*[:,-]\s*|\s+)(.+)$/i;
const QUOTED_TOKEN_RE = /['"`]([A-Za-z_][A-Za-z0-9_]*?)['"`]/g;
const FREE_PARAM_TOKEN_RE = /\b([A-Za-z_][A-Za-z0-9_]*__FREE)\b/g;

interface FreeParameterOccurrence {
  name: string;
  line: number;
}

function findFreeParameterPlaceholders(code: string): FreeParameterOccurrence[] {
  const occurrences: FreeParameterOccurrence[] = [];
  const lines = code.split(/\r?\n/);
  for (let idx = 0; idx < lines.length; idx += 1) {
    const codePart = lines[idx].split('#')[0] ?? '';
    if (!codePart.includes('__FREE')) continue;
    for (const match of codePart.matchAll(FREE_PARAM_TOKEN_RE)) {
      occurrences.push({ name: match[1], line: idx + 1 });
    }
  }
  return occurrences;
}

/**
 * Enrich cryptic parser errors with plain-English recovery guidance for beginners.
 */
export function formatParseErrorMessage(rawMessage: string, code: string): string {
  const trimmed = rawMessage.trim();
  if (!trimmed) return rawMessage;

  const freeInError = Array.from(trimmed.matchAll(FREE_PARAM_TOKEN_RE), (m) => m[1]);
  if (freeInError.length > 0) {
    const codeFree = findFreeParameterPlaceholders(code);
    const uniqueNames = Array.from(new Set(codeFree.length > 0 ? codeFree.map((f) => f.name) : freeInError));
    const sample = uniqueNames.slice(0, 3).join(', ');
    const more = uniqueNames.length > 3 ? `, +${uniqueNames.length - 3} more` : '';
    const countLabel = uniqueNames.length === 1
      ? `1 PyBioNetFit fitting placeholder (${sample})`
      : `${uniqueNames.length} PyBioNetFit fitting placeholders (e.g. ${sample}${more})`;
    return (
      `This model uses ${countLabel} with no numeric value assigned yet. ` +
      `Replace each *__FREE placeholder in "begin parameters" with a number (for example, 1.0) and click Parse or Run again. ` +
      `(${trimmed})`
    );
  }

  return trimmed;
}

interface ParsedDiagnostic {
  line: number;
  column?: number;
  message: string;
}

function clampLine(line: number, totalLines: number): number {
  if (!Number.isFinite(line) || line < 1) return 1;
  return Math.min(Math.floor(line), Math.max(1, totalLines));
}

function buildMarker(lines: string[], diag: ParsedDiagnostic): EditorMarker {
  const lineNumber = clampLine(diag.line, lines.length);
  const lineText = lines[lineNumber - 1] ?? '';
  const lineLength = lineText.length;

  let startColumn = 1;
  let endColumn = Math.max(2, lineLength + 1);

  if (diag.column !== undefined && Number.isFinite(diag.column) && diag.column >= 0) {
    // ANTLR columns are 0-based; Monaco columns are 1-based.
    startColumn = Math.min(Math.max(1, Math.floor(diag.column) + 1), Math.max(1, lineLength + 1));
    if (startColumn <= lineLength) {
      const remainder = lineText.slice(startColumn - 1);
      const tokenMatch = remainder.match(/^(\S+)/);
      const span = tokenMatch ? tokenMatch[1].length : 1;
      endColumn = Math.min(lineLength + 1, startColumn + Math.max(1, span));
    } else {
      endColumn = startColumn + 1;
    }
  }

  return {
    severity: 'error',
    message: diag.message,
    startLineNumber: lineNumber,
    endLineNumber: lineNumber,
    startColumn,
    endColumn,
  };
}

function findFallbackLine(errorMessage: string, lines: string[]): number {
  for (const match of errorMessage.matchAll(QUOTED_TOKEN_RE)) {
    const token = match[1];
    if (!token || token.length < 2) continue;
    const idx = lines.findIndex((line) => line.includes(token));
    if (idx !== -1) return idx + 1;
  }
  const firstNonEmpty = lines.findIndex((line) => line.trim().length > 0);
  return firstNonEmpty !== -1 ? firstNonEmpty + 1 : 1;
}

/**
 * Convert a BNGL parse failure message (including BNG3 line/column diagnostics)
 * into Monaco editor error markers and EditorPanel validation warnings.
 */
export function extractParseErrorDiagnostics(
  errorMessage: string,
  code: string,
): { markers: EditorMarker[]; warnings: ValidationWarning[] } {
  const trimmedMessage = errorMessage.trim();
  if (!trimmedMessage) {
    return { markers: [], warnings: [] };
  }

  const codeLines = code.length > 0 ? code.split(/\r?\n/) : [''];
  const diagnostics: ParsedDiagnostic[] = [];
  const seen = new Set<string>();

  const pushDiagnostic = (line: number, column: number | undefined, rawMessage: string) => {
    const message = rawMessage.trim();
    if (!message) return;
    const key = `${line}:${column ?? ''}:${message}`;
    if (seen.has(key)) return;
    seen.add(key);
    diagnostics.push({ line, column, message });
  };

  for (const rawLine of trimmedMessage.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    const bulletMatch = line.match(BULLET_LINE_RE);
    if (bulletMatch) {
      pushDiagnostic(
        Number(bulletMatch[1]),
        bulletMatch[2] !== undefined ? Number(bulletMatch[2]) : undefined,
        bulletMatch[3],
      );
      continue;
    }

    const antlrMatch = line.match(ANTLR_LINE_RE);
    if (antlrMatch) {
      pushDiagnostic(Number(antlrMatch[1]), Number(antlrMatch[2]), antlrMatch[3]);
      continue;
    }

    const inlineMatch = line.match(INLINE_LINE_RE);
    if (inlineMatch) {
      pushDiagnostic(
        Number(inlineMatch[1]),
        inlineMatch[2] !== undefined ? Number(inlineMatch[2]) : undefined,
        inlineMatch[3],
      );
    }
  }

  if (diagnostics.length === 0) {
    const freeInError = Array.from(trimmedMessage.matchAll(FREE_PARAM_TOKEN_RE), (m) => m[1]);
    const freeOccurrences = freeInError.length > 0 ? findFreeParameterPlaceholders(code) : [];
    if (freeOccurrences.length > 0) {
      for (const occ of freeOccurrences.slice(0, 20)) {
        pushDiagnostic(
          occ.line,
          undefined,
          `PyBioNetFit fitting placeholder "${occ.name}" has no numeric value yet. Replace it with a number (e.g. 1.0) to parse and simulate.`,
        );
      }
    } else {
      const fallbackLine = findFallbackLine(trimmedMessage, codeLines);
      pushDiagnostic(fallbackLine, undefined, trimmedMessage);
    }
  }

  const markers = diagnostics.map((diag) => buildMarker(codeLines, diag));
  const warnings: ValidationWarning[] = diagnostics.map((diag) => ({
    severity: 'error',
    message: `Line ${clampLine(diag.line, codeLines.length)}: ${diag.message}`,
  }));

  return { markers, warnings };
}

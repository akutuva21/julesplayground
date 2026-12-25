/**
 * Comment- and string-preserving BNGL formatter.
 *
 * Normalizes block indentation (2 spaces per nesting level) and collapses
 * redundant whitespace outside quoted strings and `#` comments without
 * stripping documentation comments or altering string literals.
 */

function splitCodeAndComment(line: string): { code: string; comment: string } {
  let inSingle = false;
  let inDouble = false;
  let escaped = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if ((inSingle || inDouble) && ch === '\\') {
      escaped = true;
      continue;
    }
    if (!inDouble && ch === "'") {
      inSingle = !inSingle;
      continue;
    }
    if (!inSingle && ch === '"') {
      inDouble = !inDouble;
      continue;
    }
    if (!inSingle && !inDouble && ch === '#') {
      return {
        code: line.slice(0, i),
        comment: line.slice(i).trimEnd(),
      };
    }
  }

  return { code: line, comment: '' };
}

function normalizeCodeSpacing(code: string): string {
  const trimmed = code.trim();
  if (!trimmed) return '';

  let out = '';
  let inSingle = false;
  let inDouble = false;
  let escaped = false;
  let pendingSpace = false;

  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    if (inSingle || inDouble) {
      out += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (inSingle && ch === "'") {
        inSingle = false;
      } else if (inDouble && ch === '"') {
        inDouble = false;
      }
      continue;
    }

    if (ch === "'" || ch === '"') {
      if (pendingSpace) {
        out += ' ';
        pendingSpace = false;
      }
      if (ch === "'") inSingle = true;
      else inDouble = true;
      out += ch;
      continue;
    }

    if (/\s/.test(ch)) {
      pendingSpace = true;
      continue;
    }

    if (pendingSpace) {
      out += ' ';
      pendingSpace = false;
    }
    out += ch;
  }

  return out;
}

const INDENT = '  ';
const BLOCK_START_RE = /^begin\s+[a-z_]+(?:\s+[a-z_]+)*$/i;
const BLOCK_END_RE = /^end\s+[a-z_]+(?:\s+[a-z_]+)*$/i;

export function formatBNGL(code: string): string {
  if (!code || !code.trim()) return '';

  const lines = code.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  let indentDepth = 0;
  let prevBlank = false;

  for (const rawLine of lines) {
    const { code: rawCode, comment } = splitCodeAndComment(rawLine);
    const normalizedCode = normalizeCodeSpacing(rawCode);

    if (!normalizedCode && !comment) {
      if (out.length > 0 && !prevBlank) {
        out.push('');
        prevBlank = true;
      }
      continue;
    }
    prevBlank = false;

    if (!normalizedCode && comment) {
      out.push(`${INDENT.repeat(indentDepth)}${comment}`);
      continue;
    }

    const isBlockEnd = BLOCK_END_RE.test(normalizedCode);
    const isBlockStart = BLOCK_START_RE.test(normalizedCode);

    if (isBlockEnd) {
      indentDepth = Math.max(0, indentDepth - 1);
    }

    const lineBody = comment ? `${normalizedCode}  ${comment}` : normalizedCode;
    out.push(`${INDENT.repeat(indentDepth)}${lineBody}`);

    if (isBlockStart) {
      indentDepth += 1;
    }
  }

  while (out.length > 0 && out[out.length - 1] === '') {
    out.pop();
  }

  return out.length > 0 ? `${out.join('\n')}\n` : '';
}

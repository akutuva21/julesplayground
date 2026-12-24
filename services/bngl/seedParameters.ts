/**
 * Extract parameter names used in the seed species block of a BNGL model.
 * Pure string scanner kept separate from jsep/SafeExpressionEvaluator so
 * callers that only need seed parameter names do not pull the expression parser
 * into the initial bundle.
 */
export function getSeedParameters(bnglCode: string): string[] {
  if (!bnglCode) return [];

  const lower = bnglCode.toLowerCase();
  const beginToken = 'begin seed species';
  const endToken = 'end seed species';
  const beginIdx = lower.indexOf(beginToken);
  if (beginIdx < 0) return [];
  const endIdx = lower.indexOf(endToken, beginIdx + beginToken.length);
  if (endIdx < 0) return [];

  const block = bnglCode.slice(beginIdx, endIdx + endToken.length);
  const parameterNames = new Set<string>();

  for (const raw of block.split('\n')) {
    const line = raw.split('#')[0].trim();
    if (!line || line.toLowerCase().startsWith('begin') || line.toLowerCase().startsWith('end')) continue;

    let remaining = line;
    const leadingMatch = remaining.match(/^(\d+)\s+/);
    if (leadingMatch) remaining = remaining.slice(leadingMatch[0].length);

    const labelMatch = remaining.match(/^(\S+:)\s+/);
    if (labelMatch) remaining = remaining.slice(labelMatch[0].length);

    const firstSpace = remaining.search(/\s/);
    if (firstSpace === -1) continue;

    const concentrationStr = remaining.slice(firstSpace).trim();
    if (!concentrationStr) continue;

    const idMatches = concentrationStr.matchAll(/\b([A-Za-z_][A-Za-z0-9_]*)\b/g);
    for (const match of idMatches) {
      parameterNames.add(match[1]);
    }
  }

  return Array.from(parameterNames);
}

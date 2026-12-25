export interface Parameter {
    name: string;
    value: number;
    lineIndex: number;
}

interface LiteralParameterLine {
    head: string;
    name: string;
    literal: string;
    tail: string;
}

// BNG2 ParamList::readString grammar: [index] [label:] name[=]Expression [# comment].
// Only plain numeric literals are slider-editable; expressions such as `2*kf` are not.
const LITERAL_PARAMETER_LINE =
    /^(\s*(?:\d+\s+)?(?:\w+\s*:\s+)?)([A-Za-z_]\w*)(\s*=\s*|\s+)([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)(\s*)$/;

function parseLiteralParameterLine(line: string): LiteralParameterLine | null {
    const hash = line.indexOf('#');
    const code = hash < 0 ? line : line.slice(0, hash);
    const comment = hash < 0 ? '' : line.slice(hash);
    const match = LITERAL_PARAMETER_LINE.exec(code);
    if (!match) return null;
    return { head: match[1] + match[2] + match[3], name: match[2], literal: match[4], tail: match[5] + comment };
}

/** Replace the numeric literal of parameter `name` on `line`; null when the line does not define it as a literal. */
export function setParameterLiteral(line: string, name: string, newValue: number): string | null {
    const parsed = parseLiteralParameterLine(line);
    if (!parsed || parsed.name !== name) return null;
    return `${parsed.head}${newValue}${parsed.tail}`;
}

export function parseParameters(code: string): Parameter[] {
    const lines = code.split(/\r?\n/);
    const parameters: Parameter[] = [];
    let inParamBlock = false;

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (line.startsWith('begin parameters')) {
            inParamBlock = true;
            continue;
        }
        if (line.startsWith('end parameters')) {
            inParamBlock = false;
            continue;
        }
        if (!inParamBlock) continue;
        const parsed = parseLiteralParameterLine(lines[i]);
        if (parsed) parameters.push({ name: parsed.name, value: Number(parsed.literal), lineIndex: i });
    }
    return parameters;
}

export function updateParameterInCode(code: string, param: Parameter, newValue: number): string {
    const lines = code.split(/\r?\n/);
    if (param.lineIndex >= lines.length) return code;
    const updated = setParameterLiteral(lines[param.lineIndex], param.name, newValue);
    if (updated === null) return code;
    lines[param.lineIndex] = updated;
    return lines.join('\n');
}

export function perturbParameters(code: string, variationPercent: number): string {
    const lines = code.split(/\r?\n/);
    for (const p of parseParameters(code)) {
        // Perturb value: val * (1 + rand(-v, v)); 6 significant figures avoids 1.00000000000002.
        const randomFactor = (Math.random() * 2 - 1) * (variationPercent / 100);
        const formattedValue = Number((p.value * (1 + randomFactor)).toPrecision(6));
        lines[p.lineIndex] = setParameterLiteral(lines[p.lineIndex], p.name, formattedValue) ?? lines[p.lineIndex];
    }
    return lines.join('\n');
}

export function perturbParameterOverrides(params: Record<string, number>, variationPercent: number): Record<string, number> {
    const overrides: Record<string, number> = {};

    // ⚡ Bolt Performance Optimization:
    // Moved variationFactor out of the loop and replaced Object.entries().forEach with a for...in loop
    // to avoid array allocation in the robustness loop.
    const variationFactor = variationPercent / 100;

    for (const name in params) {
        if (Object.prototype.hasOwnProperty.call(params, name)) {
            const val = params[name];
            // Avoid perturbing 0 or 1 integers if they look like flags? No, perturb everything.
            // If value is 0, it stays 0 unless we add additive noise.
            // Multiplicative noise on 0 is 0.
            // Assuming mostly Rate Constants > 0.

            const randomFactor = (Math.random() * 2 - 1) * variationFactor;
            overrides[name] = val * (1 + randomFactor);
        }
    }

    return overrides;
}

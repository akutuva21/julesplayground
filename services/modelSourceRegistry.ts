import type { BNGLModel } from '../types';

const modelSources = new WeakMap<BNGLModel, string>();
const modelSpeciesSources = new WeakMap<object, string>();
const modelParamSnapshots = new WeakMap<object, Record<string, number>>();

export function registerModelSource(model: BNGLModel, code: string): void {
  if (!model || typeof code !== 'string') return;
  modelSources.set(model, code);
  if (Array.isArray(model.species)) {
    modelSpeciesSources.set(model.species, code);
    modelParamSnapshots.set(model.species, { ...(model.parameters || {}) });
  }
}

export function getRegisteredModelSource(model?: BNGLModel | null): string | undefined {
  if (!model) return undefined;
  const inline = (model as { bnglSource?: unknown; source?: unknown }).bnglSource
    ?? (model as { source?: unknown }).source;
  if (typeof inline === 'string' && inline.trim().length > 0) {
    return inline;
  }
  return modelSources.get(model)
    ?? (Array.isArray(model.species) ? modelSpeciesSources.get(model.species) : undefined);
}

/**
 * Infer numeric parameter edits applied to a parsed model (e.g. via sliders)
 * relative to the baseline parameter snapshot captured when its BNGL source was registered.
 * Returns undefined when the model carries a different inline BNGL source.
 */
export function inferRegisteredModelParameterOverrides(
  model?: BNGLModel | null,
): Record<string, number> | undefined {
  if (!model || !Array.isArray(model.species) || !model.parameters) return undefined;
  const baseline = modelParamSnapshots.get(model.species);
  if (!baseline) return undefined;

  const registeredSource =
    modelSources.get(model) ?? modelSpeciesSources.get(model.species);
  const inline = (model as { bnglSource?: unknown; source?: unknown }).bnglSource
    ?? (model as { source?: unknown }).source;
  if (
    typeof inline === 'string' &&
    inline.trim().length > 0 &&
    registeredSource !== undefined &&
    inline !== registeredSource
  ) {
    return undefined;
  }

  const changed: Record<string, number> = {};
  let hasChanges = false;
  for (const [key, value] of Object.entries(model.parameters)) {
    if (typeof value === 'number' && Number.isFinite(value) && baseline[key] !== value) {
      changed[key] = value;
      hasChanges = true;
    }
  }
  return hasChanges ? changed : undefined;
}

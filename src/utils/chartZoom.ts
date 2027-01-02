/** Recharts reports sample coordinates in axis space, including zero for log10(1). */
export function getZoomCoordinate(event: unknown): number | null {
  if (!event || typeof event !== 'object' || !('activeLabel' in event)) return null;
  const { activeLabel } = event;
  return typeof activeLabel === 'number' && Number.isFinite(activeLabel) ? activeLabel : null;
}

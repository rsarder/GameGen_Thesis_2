export function spawnDoorGate(scene, adapter, x, y, opts = {}) {
  // Sanitize numeric inputs and clamp sizes to sensible minima
  const toNum = (v, def=0) => (typeof v === 'number' && Number.isFinite(v)) ? v : def;
  const {
    width = 24,
    height = 48,
    color = 0xaa3333
  } = opts;
  const w = Math.max(1, toNum(width, 24));
  const h = Math.max(1, toNum(height, 48));
  const px = toNum(x, 0);
  const py = toNum(y, 0);
  const gate = adapter.addStaticRect(px, py, w, h, 'doorGate');
  if (gate.setFillStyle) gate.setFillStyle(color, 0.7);
  gate.__open = false;
  return gate;
}

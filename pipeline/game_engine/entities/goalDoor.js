export function spawnGoalDoor(scene, adapter, x, y, params={}) {
  // Sanitize numeric inputs and clamp sizes to sensible minima
  const toNum = (v, def=0) => (typeof v === 'number' && Number.isFinite(v)) ? v : def;
  const w = Math.max(1, toNum(params.width ?? 28, 28));
  const h = Math.max(1, toNum(params.height ?? 42, 42));
  const px = toNum(x, 0);
  const py = toNum(y, 0);
  const rect = adapter.addStaticRect(px, py, w, h, 'goalDoor');
  rect.setFillStyle(0x90ee90, 0.9);
  rect.__kind = 'goalDoor';
  rect.setDepth(2);
  return rect;
}

export function spawnKillZone(scene, adapter, x, y, w, h, params={}) {
  // Sanitize numeric inputs and clamp sizes to sensible minima
  const toNum = (v, def=0) => (typeof v === 'number' && Number.isFinite(v)) ? v : def;
  const px = toNum(x, 0), py = toNum(y, 0);
  const pw = Math.max(1, toNum(w, 1)), ph = Math.max(1, toNum(h, 1));
  const rect = adapter.addStaticRect(px, py, pw, ph, 'killZone');
  rect.setFillStyle(0xef476f, 0.5);
  rect.__kind = 'killZone';
  rect.setDepth(0);
  return rect;
}

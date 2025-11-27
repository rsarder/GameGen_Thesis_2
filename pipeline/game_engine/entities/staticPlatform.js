export function spawnStaticPlatform(scene, adapter, x, y, w, h, params={}) {
  // Sanitize numeric inputs; clamp width/height to at least 1
  const toNum = (v, def=0) => (typeof v === 'number' && Number.isFinite(v)) ? v : def;
  const px = toNum(x, 0);
  const py = toNum(y, 0);
  const pw = Math.max(1, toNum(w, 1));
  const ph = Math.max(1, toNum(h, 1));
  const rect = adapter.addStaticRect(px, py, pw, ph, 'platform');
  rect.__kind = 'platform';
  rect.setDepth(1);
  return rect;
}

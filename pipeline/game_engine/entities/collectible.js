export function spawnCollectible(scene, adapter, x, y, opts = {}) {
  const { w = 12, h = 12 } = opts;
  const c = adapter.addStaticRect(x, y, w, h, 'collectible');
  if (c.setFillStyle) c.setFillStyle(0xffff00, 0.8);
  c.__kind = 'collectible';
  return c;
}

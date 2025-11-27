export function spawnEnemy(scene, adapter, x, y, opts = {}) {
  const { w=20, h=20, kind='static', patrol={speed:60,dx:50}, chase={speed:100, radius:120} } = opts;
  const e = adapter.addDynamicRect(x, y, w, h, 'enemy', 0xff4444);
  e.__kind = kind;
  e.__patrol = patrol;
  e.__chase = chase;
  e.__dir = 1;
  return e;
}

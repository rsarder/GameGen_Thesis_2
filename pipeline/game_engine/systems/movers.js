/**
 * Very simple movers: level.movers [{ x,y,w,h, toX,toY, durationMs, yoyo, holdMs }]
 * Arcade-only friendly via body-immovable rectangles; Matter will still move visual rect.
 */
export function createMovers(scene, adapter, movers) {
  // Manual mover implementation. Returns an object containing an array
  // of update functions and an array of the mover rectangles.  The
  // return signature has been extended so that LevelScene can access
  // the mover rectangles for tagging and collision policy purposes.
  const updateFns = [];
  const moverRects = [];
  (movers || []).forEach(m => {
    // Sanitize numbers and provide defaults
    const toNum = (v, def = 0) => (typeof v === 'number' && Number.isFinite(v)) ? v : def;
    const startX = toNum(m.x, 0);
    const startY = toNum(m.y, 0);
    const width  = toNum(m.w, 32);
    const height = toNum(m.h, 16);
    const destX  = toNum(m.toX, startX);
    const destY  = toNum(m.toY, startY);
    const duration = Math.max(1, toNum(m.durationMs, 2000));
    const hold     = Math.max(0, toNum(m.holdMs, 0));
    const yoyo     = !!m.yoyo;
    // Spawn the mover rectangle. Note: adapter.addStaticRect expects top-left.
    const r = adapter.addStaticRect(startX, startY, width, height, 'mover');
    if (r.setFillStyle) r.setFillStyle(0x8888ff, 0.6);
    moverRects.push(r);
    // Movement state
    let t = 0;
    let dir = 1;
    let holdTimer = 0;
    const updateFn = (time, dt) => {
      // dt is in milliseconds
      if (holdTimer > 0) {
        holdTimer -= dt;
        if (holdTimer < 0) holdTimer = 0;
        return;
      }
      t += (dt / duration) * dir;
      // clamp and flip if necessary
      if (t >= 1) {
        t = 1;
        if (yoyo) {
          dir = -1;
          holdTimer = hold;
        } else {
          t = 0;
          holdTimer = hold;
        }
      } else if (t <= 0) {
        t = 0;
        if (yoyo) {
          dir = 1;
          holdTimer = hold;
        }
      }
      // Linear interpolation between start and dest top-left positions
      const newX = startX + (destX - startX) * t;
      const newY = startY + (destY - startY) * t;
      // setPosition expects center coordinates (add half width/height)
      r.setPosition(newX + width / 2, newY + height / 2);
    };
    updateFns.push(updateFn);
  });
  return { updateFns, moverRects };
}

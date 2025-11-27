export function createEnemySystem(scene, adapter, player, enemies) {
  const bodyVX = (o)=> (o.body && o.body.velocity ? o.body.velocity.x : 0);
  scene.events.on('update', () => {
    enemies.forEach(e => {
      if (!e.body) return;
      const kind = e.__kind || 'static';
      if (kind === 'static') { adapter.setVelocity(e, 0, e.body.velocity.y || 0); return; }
      if (kind === 'patrol') {
        const s = (e.__patrol && e.__patrol.speed) || 60;
        adapter.setVelocity(e, s * (e.__dir||1), e.body.velocity.y||0);
        if (e.x % 200 < 5) e.__dir = -(e.__dir||1); // crude periodic flip
        return;
      }
      if (kind === 'chase') {
        const r = (e.__chase && e.__chase.radius) || 120;
        const dx = (player.x - e.x), dy = (player.y - e.y);
        const d2 = dx*dx + dy*dy;
        if (d2 < r*r) {
          const s = (e.__chase && e.__chase.speed) || 100;
          const mag = Math.max(1, Math.sqrt(d2));
          adapter.setVelocity(e, s*dx/mag, s*dy/mag);
        } else {
          adapter.setVelocity(e, 0, e.body.velocity.y||0);
        }
      }
    });
  });
  // Damage hook (overlap): simply respawn player for now
  enemies.forEach(e => adapter.overlaps(player, e, () => {
    scene.events.emit('respawn'); // existing respawn flow will relocate player
  }));
}

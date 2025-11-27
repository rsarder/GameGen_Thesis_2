export function createCollectibleSystem(scene, adapter, player, collectibles) {
  collectibles.forEach(c => {
    adapter.overlaps(player, c, () => {
      const prog = scene.registry.get('__progress') || { abilities:{}, flags:{}, coins:0 };
      prog.coins = (prog.coins||0) + 1;
      scene.registry.set('__progress', prog);
      if (c.destroy) c.destroy();
    });
  });
}

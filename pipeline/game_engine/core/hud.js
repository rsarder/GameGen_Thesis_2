// Minimal HUD/overlay slots. LLM can supply content later; engine just provides anchors.
export function createHud(scene) {
  const root = scene.add.layer(); // placeholder; could evolve into rexUI containers
  root.setName('HUDRoot');
  return {
    root,
    setLevelName(name) {
      // Easy placeholder text in top-center
      const existing = scene.children.getByName('HUDLevelName');
      if (existing) existing.destroy();
      const t = scene.add.text(scene.scale.width/2, 12, name ?? '', { fontSize: '14px', color: '#ffffff' })
        .setOrigin(0.5, 0).setScrollFactor(0).setName('HUDLevelName');
      root.add(t);
    }
  };
}

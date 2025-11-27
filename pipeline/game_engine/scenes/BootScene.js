import { info } from '../core/log.js';
export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }
  preload() {
    info('BootScene preload');
    // Dynamically load any assets declared in the pack metadata.  The
    // runtime places the loaded pack on window.__PACK__.  Modules and
    // packs can declare an array `meta.assets` like:
    //   [{ key:'npcSprite', src:'npc.png', type:'image' }].  Assets
    // are loaded relative to the generated/assets/ directory.
    try {
      const p = (typeof window !== 'undefined') ? window.__PACK__ : null;
      const assets = (p && p.meta && Array.isArray(p.meta.assets)) ? p.meta.assets : [];
      assets.forEach(asset => {
        if (!asset || !asset.key || !asset.src) return;
        const path = `generated/assets/${asset.src}`;
        const type = asset.type || 'image';
        switch (type) {
          case 'image':
            this.load.image(asset.key, path);
            break;
          case 'audio':
            this.load.audio(asset.key, path);
            break;
          case 'atlas':
            if (asset.json) {
              this.load.atlas(asset.key, path, `generated/assets/${asset.json}`);
            }
            break;
          default:
            // Unknown type: attempt to load as image
            this.load.image(asset.key, path);
            break;
        }
      });
    } catch (e) {
      console.warn('[BOOT] Asset preload error', e);
    }
  }
  create() {
    // Start the Level scene after assets are loaded.  Phaser will
    // automatically start the Level scene once preload completes.
    this.scene.start('Level');
  }
}

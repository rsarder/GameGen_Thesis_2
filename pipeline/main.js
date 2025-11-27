// main.js — boots Phaser and loads a pack via runtime loader.
import { engineConfig, events, LevelScene } from './game_engine/index.js';
import { loadPackAndConfigure } from './runtime.js';

// 1) Load pack + configure engine flags based on URL / defaults
const { pack } = await loadPackAndConfigure(engineConfig);

// 2) Spin up Phaser
const config = {
  type: Phaser.AUTO,
  parent: 'game',
  width: 960,
  height: 540,
  backgroundColor: '#14182c',
  physics: {
    default: 'arcade',
    // Force Arcade physics to run at a fixed frequency. Setting fps ensures a
    // deterministic step length. When fixedStep is true, Phaser will not try
    // to compensate for larger deltas by sub-stepping.
    arcade: {
      gravity: { y: 0 },
      debug: false,
      fps: 120,
      timeScale: 1,
      useTree: true,
      fixedStep: true
    }
  },
  scene: []
};
const game = new Phaser.Game(config);

// 3) Add our LevelScene with the pack
game.scene.add('Level', new LevelScene(pack), true);

// 4) Deterministic randomness discipline in test mode. Phaser and the engine
// use Math.random internally (e.g., for generating IDs), so instead of
// throwing, replace Math.random with a seeded pseudo‑random generator when
// running in test mode. Agents and procedural code should use the seeded
// RNG exposed in sandbox context (ctx.rand). This wrapper preserves
// determinism while allowing Phaser internals to operate.
(function(){
  try {
    // Choose a seed based on the loaded pack meta.seed if present, or a
    // fallback constant. Use the __ENGINE_CTX or engineConfig if available.
    let seedCandidate = 1234;
    try {
      if (pack && pack.meta && Number.isFinite(pack.meta.seed)) {
        seedCandidate = pack.meta.seed;
      } else if (typeof window !== 'undefined' && window.__ENGINE_CTX && Number.isFinite(window.__ENGINE_CTX.seed)) {
        seedCandidate = window.__ENGINE_CTX.seed;
      }
    } catch {}
    // Mulberry32 PRNG (fast, simple, deterministic)
    function mulberry32(a) {
      return function() {
        let t = a += 0x6D2B79F5;
        t = Math.imul(t ^ t >>> 15, t | 1);
        t ^= t + Math.imul(t ^ t >>> 7, t | 61);
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
      };
    }
    if (engineConfig.testMode) {
      const originalRandom = Math.random;
      const seededRand = mulberry32((seedCandidate | 0) ^ 0xA5A5A5A5);
      Math.random = function() { return seededRand(); };
      // expose a restore hook to revert Math.random if absolutely needed
      window.__RESTORE_RANDOM__ = () => {
        Math.random = originalRandom;
      };
    }
  } catch(e) {
    console.warn('[ENGINE WARN] Could not set deterministic Math.random()', e);
  }
})();

// 4) Deterministic automation API. Expose a helper on window.__GAME that
// external test harnesses can use to drive the simulation via injected input
// state, advance the game loop a fixed number of steps, and capture
// deterministic snapshots.
window.__GAME = {
  events,
  game,
  /** Enable or disable test mode at runtime. */
  setTestMode(v) { engineConfig.testMode = !!v; },
  getTestMode() { return engineConfig.testMode; },
  /** Reload the Level scene with a new pack object. */
  reloadWithPack(newPack) {
    game.scene.stop('Level');
    game.scene.remove('Level');
    game.scene.add('Level', new LevelScene(newPack), true);
  },
  /** Inject a button press. Keys are high-level actions: 'left','right','jump', or 'dash'. */
  press(sceneKey = 'Level', key) {
    const scene = game.scene.getScene(sceneKey);
    if (!scene) return;
    const inj = scene.registry.get('__testInput__') || {};
    const action = String(key).toLowerCase();
    if (['left','arrowleft'].includes(action)) inj.left = true;
    else if (['right','arrowright'].includes(action)) inj.right = true;
    else if (['jump','up','arrowup','space'].includes(action)) inj.jump = true;
    else if (['dash','shift'].includes(action)) inj.dash = true;
    scene.registry.set('__testInput__', inj);
  },
  /** Release a button press previously pressed. */
  release(sceneKey = 'Level', key) {
    const scene = game.scene.getScene(sceneKey);
    if (!scene) return;
    const inj = scene.registry.get('__testInput__') || {};
    const action = String(key).toLowerCase();
    if (['left','arrowleft'].includes(action)) inj.left = false;
    else if (['right','arrowright'].includes(action)) inj.right = false;
    else if (['jump','up','arrowup','space'].includes(action)) inj.jump = false;
    else if (['dash','shift'].includes(action)) inj.dash = false;
    scene.registry.set('__testInput__', inj);
  },
  /** Clear any injected input state on a scene. */
  clear(sceneKey = 'Level') {
    const scene = game.scene.getScene(sceneKey);
    if (!scene) return;
    scene.registry.set('__testInput__', { left:false, right:false, jump:false, dash:false });
  },
  /** Advance the game loop a fixed number of steps. */
  step(sceneKey = 'Level', count = 1) {
    const scene = game.scene.getScene(sceneKey);
    if (!scene) return;
    for (let i = 0; i < (count || 1); i++) {
      game.step();
    }
  },
  /** Capture a snapshot of the given scene. */
  snapshot(sceneKey = 'Level') {
    const scene = game.scene.getScene(sceneKey);
    if (!scene) return null;
    const player = scene.player;
    const body = player?.body;
    const ticks = scene.registry.get('__ticks') || 0;
    const prog = scene.registry.get('__progress') || {};
    if (!player || !body) return null;
    return {
      tick: ticks,
      position: { x: player.x, y: player.y },
      velocity: { x: body.velocity.x, y: body.velocity.y },
      progress: { ...prog }
    };
  },
  /** Report currently running scenes and state info. */
  status() {
    const list = {};
    game.scene.getScenes(true).forEach(s => {
      list[s.scene.key] = {
        active: s.scene.isActive(),
        ticks: s.registry?.get('__ticks') || 0
      };
    });
    return list;
  }
};

// 5) Wire the topbar button
document.getElementById('toggleMode')?.addEventListener('click', () => {
  engineConfig.testMode = !engineConfig.testMode;
  console.log('[ENGINE] testMode =', engineConfig.testMode);
});

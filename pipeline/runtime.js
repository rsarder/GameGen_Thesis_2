// runtime.js — loads a pack from ./generated if present, else uses a safe sample.
// Also reads URL params (e.g., ?testMode=1) to set engine flags.

function getURLBool(name, fallback = null) {
  const v = new URLSearchParams(location.search).get(name);
  if (v === null) return fallback;
  return v === '1' || v === 'true' || v === '';
}

async function tryFetchJSON(path) {
  try {
    const res = await fetch(path, { cache: 'no-store' });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function samplePack() {
  // Minimal valid pack for Phase 0 engine (see packs_contract.md).
  return {
    level: {
      meta: { name: 'Sample Level' },
      spawn: { x: 64, y: 64 },
      goal: { x: 720, y: 420 },
      platforms: [
        { x: 0, y: 500, w: 960, h: 40 },     // ground
        { x: 200, y: 420, w: 120, h: 20 },
        { x: 380, y: 360, w: 140, h: 20 },
        { x: 560, y: 300, w: 160, h: 20 }
      ],
      checkpoints: [
        { x: 400, y: 340, w: 20, h: 20 }
      ],
      killZones: [
        { x: -1000, y: 560, w: 5000, h: 120 } // bottom void
      ],
      physics: { gravityY: 1300 },
      player: { runSpeed: 360, jumpSpeed: 600, maxAirJumps: 1 }
    }
  };
}

/**
 * Loads pack and applies config flags.
 * @param {import('./game_engine/core/config.js').engineConfig} engineConfig
 * @returns {Promise<{ pack: any }>}
 */
export async function loadPackAndConfigure(engineConfig) {
  // URL flags have priority if present
  const urlTestMode = getURLBool('testMode', null);
  if (urlTestMode !== null) engineConfig.testMode = urlTestMode;

  // Try a generated pack first (pipeline/generated/pack.runtime.json)
  let pack = await tryFetchJSON('./generated/pack.runtime.json');

  // Fallback to legacy path (if your pipeline emits another filename)
  if (!pack) pack = await tryFetchJSON('./generated/levels.json'); // legacy compatibility (will likely not match Phase 0 schema)

  // Normalize any pack indirections (level references) before applying config overrides.
  // This ensures that engineConfig reads the correct level parameters.  Packs may
  // specify a special __use field to reference `levels[n]`. We resolve these
  // references here.
  (function resolveIndirections(pkg) {
    if (!pkg) return;
    if (pkg.level && typeof pkg.level === 'object' && pkg.level.__use && Array.isArray(pkg.levels)) {
      const use = String(pkg.level.__use);
      const match = use.match(/^levels\[(\d+)\]$/);
      if (match) {
        const idx = parseInt(match[1], 10);
        if (Number.isInteger(idx) && idx >= 0 && idx < pkg.levels.length) {
          pkg.level = pkg.levels[idx];
        }
      }
    }
    if (!pkg.level && Array.isArray(pkg.levels) && pkg.levels.length > 0) {
      pkg.level = pkg.levels[0];
    }
  })(pack);


// If pack specifies physics engine, prefer it
if (pack && pack.level && pack.level.physics && pack.level.physics.engine) {
  engineConfig.physics = pack.level.physics.engine;
}
// Ability default overrides
if (pack && pack.level && pack.level.abilitiesDefaults) {
  engineConfig.abilities = Object.assign({}, engineConfig.abilities || {}, pack.level.abilitiesDefaults);
}
  // Final fallback: built-in sample
  if (!pack) pack = samplePack();

  // Expose the loaded pack on the global window so that BootScene
  // or other engine components can access metadata such as asset
  // definitions before the LevelScene starts.  This is safe because
  // packs are immutable after load and read‑only to user code.  If
  // running under Node (e.g. tests) window may be undefined.
  try {
    if (typeof window !== 'undefined') {
      window.__PACK__ = pack;
    }
  } catch {}

  // Light normalization for the legacy `levels.json` shape (best-effort)
  if (pack && !pack.level && pack.spawn && pack.goal) {
    pack = { level: pack };
  }

  return { pack };
}

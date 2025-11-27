import { engineConfig } from '../core/config.js';
import { info, warn } from '../core/log.js';
import { events } from '../core/events.js';
import { createArcadeAdapter } from '../adapters/physicsAdapter.arcade.js';
import { createMatterAdapter } from '../adapters/physicsAdapter.matter.js';
import { spawnPlayer, spawnStaticPlatform, spawnGoalDoor, spawnCheckpoint, spawnKillZone } from '../entities/index.js';
import { spawnDoorGate } from '../entities/doorGate.js';
import { createMovementSystem } from '../systems/movement.js';
import { wireGoalSystem } from '../systems/goal.js';
import { createRespawnSystem } from '../systems/respawn.js';
import { createCollectibleSystem } from '../systems/collectibles.js';
import { createEnemySystem } from '../systems/enemies.js';
import { spawnEnemy } from '../entities/enemy.js';
import { spawnCollectible } from '../entities/collectible.js';
import { createTriggerSystem } from '../systems/triggers.js';
import { createMovers } from '../systems/movers.js';
import { applyPoliciesFromGDD } from '../policies/index.js';
import { runValidation, handleValidationOutcome } from '../validation/index.js';
import { createHud } from '../core/hud.js';
import { makeSandboxContext } from '../modding/sandbox.js';

// Tag‑based interaction policy utilities
import { getBaseInteractionPolicy, mergeInteractionPolicy, compileInteractions } from '../policies/interaction.js';

// Extended modding registry.  Allows world modules to register custom
// systems, entities, behaviours, actions and HUD elements.  See
// modding/registry.js for details.
import { Registry } from '../modding/registry.js';
// Built‑in modding primitives (health system, actions, HUD elements)
import { registerBuiltins } from '../modding/builtins.js';
// Rule presets: maps preset names to system/hud suggestions
import { rulePresets } from '../content/rulePresets.js';

export class LevelScene extends Phaser.Scene {
  constructor(pack) {
    super('Level');
    this._pack = pack || { level: { spawn: { x: 32, y: 32 }, goal: { x: 400, y: 32 } } };
    // Storage for modded per‑tick callbacks
    this.__behaviourTicks = [];
    this.__hudUpdates = [];
    this.__systemInstances = [];
  }

  init(data) {
    // pack can also be passed via data
    if (data && data.pack) this._pack = data.pack;
  }

  async create() {
    // Validate pack and ensure a level is present. If no level is defined,
    // show an error message and pause. This prevents crashes when pack.level
    // is undefined or levels[] is empty.
    const packData = this._pack;

    // Ensure per‑tick callback arrays exist even if early returns occur.  Without
    // initialising __updateFns here, the update() method may attempt to
    // iterate over an undefined value if create() exits early (e.g., due to
    // validation errors).  Initialise to an empty array up front.
    this.__updateFns = this.__updateFns || [];

    // Merge a rules preset into meta.systems/hud.  If the pack specifies
    // meta.rulesPreset and the preset exists, we append its systems and
    // hud entries to the pack meta.  This occurs before validation so
    // that preset systems will be initialised.  Presets act as
    // suggestions; packs can override by defining meta.systems or
    // meta.hud explicitly.
    try {
      const presetName = packData?.meta?.rulesPreset;
      if (presetName && rulePresets[presetName]) {
        const preset = rulePresets[presetName];
        packData.meta = packData.meta || {};
        if (Array.isArray(preset.systems)) {
          packData.meta.systems = packData.meta.systems || [];
          // shallow copy to avoid mutating preset arrays on reuse
          packData.meta.systems.push(...preset.systems.map(sys => ({ ...sys })));
        }
        if (Array.isArray(preset.hud)) {
          packData.meta.hud = packData.meta.hud || [];
          packData.meta.hud.push(...preset.hud.map(h => ({ ...h })));
        }
      }
    } catch (e) {
      console.warn('[ENGINE] Failed merging rules preset', e);
    }

    // Register built‑in modded primitives (systems, actions, HUD).
    // We do this here before world modules so they can override
    // built‑ins if necessary.
    try {
      registerBuiltins();
    } catch (e) {
      console.warn('[MODDING] Builtins registration error', e);
    }
    if (!packData || (!packData.level && !(Array.isArray(packData.levels) && packData.levels.length > 0))) {
      console.error('[ENGINE ERROR] Missing level object');
      try {
        this.add.text(20, 20, 'Missing level data', { fontSize: '16px', color: '#ff6666' });
      } catch {}
      this.scene.pause();
      return;
    }

    // Reset deterministic tick counter for this scene. Each update will bump this.
    this.registry.set('__ticks', 0);
    this._pauseKey = this.input.keyboard.addKey('P');
    // UI messages
    const ui = this.scene.get('UI'); if (ui) ui.events.emit('show-start', (this._pack.level && this._pack.level.meta && this._pack.level.meta.name) || 'Level');
    const gp = this.game.registry.get('__progress') || { abilities: {}, flags: {} };
    this.registry.set('__progress', gp);
    this.game.registry.set('__progress', gp);

    const pack = this._pack;
    const outcome = runValidation(pack);
    // Store validation outcome for debug overlay or reporting
    this.__validationOutcome = outcome;
    handleValidationOutcome(outcome);

    // Prepare to load world modules.  We first import all modules
    // listed in meta.worldModules and collect their register
    // functions.  Once the adapter is created (Arcade/Matter), we
    // invoke each register function with the registry and adapter so
    // that systems and entity factories can close over the adapter.
    const registry = Registry;
    const worldMods = (pack.meta && Array.isArray(pack.meta.worldModules)) ? pack.meta.worldModules : [];
    const modRegisters = [];
    for (const rel of worldMods) {
      try {
        // Import world modules relative to the scenes directory. Without
        // explicitly walking up to the generated folder, browsers treat
        // `generated/...` as a bare specifier and fail to resolve it. By
        // prefixing with '../../generated/', we reliably reach the
        // generated directory from game_engine/scenes.
        const mod = await import(/* @vite-ignore */ `../../generated/${rel}`);
        if (mod && typeof mod.register === 'function') {
          modRegisters.push(mod.register);
        }
      } catch (err) {
        console.warn('[MODDING] Failed to load world module', rel, err);
      }
    }

    const lvl = pack.level;

    // -----------------------------------------------------------------------
    // Layout intents preprocessor.  If the level defines `layoutIntents`,
    // expand these high-level patterns into concrete platform definitions.
    // This allows LLM agents to specify staircases and other simple
    // structures without manually listing every rectangle.  Intents are
    // ignored in public/strict mode.
    if (lvl && Array.isArray(lvl.layoutIntents)) {
      try {
        const newPlatforms = Array.isArray(lvl.platforms) ? lvl.platforms.slice() : [];
        for (const intent of lvl.layoutIntents) {
          if (!intent || typeof intent !== 'object') continue;
          const kind = String(intent.kind || '').toLowerCase();
          if (kind === 'staircase') {
            // Place a staircase of platforms.  Accept `steps`, `width`, `height`, and `start`.
            const steps = Number.isFinite(intent.steps) ? Math.max(1, intent.steps) : 5;
            const stepW = Number.isFinite(intent.width) ? intent.width : 80;
            const stepH = Number.isFinite(intent.height) ? intent.height : 40;
            const start = intent.start || {};
            const sx = Number.isFinite(start.x) ? start.x : 0;
            const sy = Number.isFinite(start.y) ? start.y : 300;
            for (let i = 0; i < steps; i++) {
              newPlatforms.push({ x: sx + i * stepW, y: sy - i * stepH, w: stepW, h: 16 });
            }
          } else if (kind === 'gap') {
            // Create two platforms separated by a gap.  This allows LLMs to specify
            // simple pits without listing each rectangle.  Accept `left` (starting
            // x for the first platform), `y` (vertical position), `platformWidth`
            // and `gapWidth`.  Defaults produce two 80px wide platforms with an
            // 80px gap between them.
            const left = Number.isFinite(intent.left) ? intent.left : 0;
            const y = Number.isFinite(intent.y) ? intent.y : 300;
            const pw = Number.isFinite(intent.platformWidth) ? intent.platformWidth : 80;
            const gapW = Number.isFinite(intent.gapWidth) ? intent.gapWidth : 80;
            newPlatforms.push({ x: left, y: y, w: pw, h: 16 });
            newPlatforms.push({ x: left + pw + gapW, y: y, w: pw, h: 16 });
          } else {
            console.warn('[ENGINE] Unknown layout intent kind:', intent.kind);
          }
        }
        // Overwrite level platforms with expanded list and remove intents to avoid reprocessing
        lvl.platforms = newPlatforms;
        delete lvl.layoutIntents;
      } catch (e) {
        console.warn('[ENGINE] Failed processing layout intents', e);
      }
    }
    const hud = createHud(this);
    hud.setLevelName(lvl.meta?.name || 'Untitled');

    this.registry.set('gravityY', lvl.physics?.gravityY ?? engineConfig.defaults.gravityY);

    // Adapter (Arcade for now)
    const adapter = (engineConfig.physics === 'matter') ? createMatterAdapter(this) : createArcadeAdapter(this);
    // Now that the adapter exists, invoke module register functions.
    try {
      for (const fn of modRegisters) {
        if (typeof fn === 'function') {
          try { fn(registry, adapter); } catch (e) { console.warn('[MODDING] Module register error', e); }
        }
      }
    } catch (e) {
      console.warn('[MODDING] Error registering world modules', e);
    }

    // ---------------------------------------------------------------------
    // Procedural level builder execution
    //
    // If the level definition contains an `impl` field with a module
    // and export, dynamically import the module from the generated folder
    // and invoke the builder function.  The builder will receive this
    // scene and a sandbox context that exposes deterministic random
    // functions and spawn helpers bound to the current adapter.  Any
    // objects spawned by the builder are added directly to the scene.  If
    // the import fails or the exported function is not callable, we
    // gracefully fall back to the declarative layout.
    if (lvl && typeof lvl.impl === 'object' && lvl.impl) {
      const modRef = lvl.impl;
      try {
        const rel = String(modRef.module || '').replace(/^\.\//, '');
        if (rel) {
          // Import relative to game_engine/scenes directory: ../../generated/<module>
          const mod = await import(/* @vite-ignore */ `../../generated/${rel}`);
          const expName = modRef.export || 'default';
          const builder = mod && (mod[expName] || mod.default || mod.build);
          if (typeof builder === 'function') {
            const ctx = makeSandboxContext({
              seed: (pack.meta && typeof pack.meta.seed === 'number') ? pack.meta.seed : 1337,
              fixedDelta: 1 / 120,
              scene: this,
              adapter,
              progress: this.registry.get('__progress'),
            });
            try {
              await builder(this, ctx);
            } catch (e) {
              console.warn('[MODDING] Error executing level builder', rel, e);
            }
          }
        }
      } catch (e) {
        console.warn('[MODDING] Failed to load level builder', modRef, e);
      }
    }

    // Entities
    // Sanitize spawn against kill zones. If provided spawn lies inside any kill zone, move it above that zone.
    function adjustSpawn(spawn, killZones = []) {
      let sx = Number.isFinite(spawn?.x) ? spawn.x : 0;
      let sy = Number.isFinite(spawn?.y) ? spawn.y : 0;
      for (const kz of (killZones || [])) {
        const kx1 = kz.x, kx2 = kz.x + kz.w;
        const ky1 = kz.y, ky2 = kz.y + kz.h;
        if (sx >= kx1 && sx <= kx2 && sy >= ky1 && sy <= ky2) {
          sy = ky1 - 16;
        }
      }
      return { x: sx, y: sy };
    }
    const playerParams = Object.assign({}, lvl.player ?? {});
    const safeSpawn = adjustSpawn(lvl.spawn, lvl.killZones);
    const player = spawnPlayer(this, adapter, safeSpawn.x, safeSpawn.y, playerParams);
    // Expose player on the scene for the automation API snapshotter
    this.player = player;

    // Build platform definitions.  If no platforms are present and testMode is
    // enabled, insert a fallback floor across the bottom of the viewport.
    let platformDefs = Array.isArray(lvl.platforms) ? lvl.platforms.slice() : [];
    if (platformDefs.length === 0 && engineConfig.testMode) {
      const gw = Number(this.game.config.width) || 960;
      const gh = Number(this.game.config.height) || 540;
      const h = 40;
      platformDefs.push({ x: 0, y: gh - h, w: gw, h: h });
      warn('No platforms defined – inserted fallback floor in test mode');
    }
    const platforms = platformDefs.map(p => spawnStaticPlatform(this, adapter, p.x, p.y, p.w, p.h));
    // Attach behaviours to static platforms if defined in the pack
    platforms.forEach((ent, idx) => {
      const def = (lvl.platforms && lvl.platforms[idx]) || {};
      const list = (def.behaviours || def.behaviors) || [];
      for (const b of list) {
        const name = b.name;
        if (!name) continue;
        const params = { ...b };
        delete params.name;
        const tick = registry.createBehaviour(name, this, ent, params);
        if (typeof tick === 'function') this.__behaviourTicks.push(tick);
      }
    });
    const goal = spawnGoalDoor(this, adapter, lvl.goal.x, lvl.goal.y, {});
    // expose goal on the scene for overlap detection and snapshotting
    this.__goal = goal;
    const checkpoints = (lvl.checkpoints ?? []).map(c => spawnCheckpoint(this, adapter, c.x, c.y, c.w, c.h));
    const killZones = (lvl.killZones ?? []).map(k => spawnKillZone(this, adapter, k.x, k.y, k.w, k.h));

    // Collisions
    platforms.forEach(p => adapter.collides(player, p));
    // (goal/checkpoints/killZones are overlaps in their systems)

    // Detect overlap between the player and the goal. When the player reaches
    // the goal, call onGoalReached() to progress to the next level or end.
    try {
      if (this.physics && this.player && this.__goal) {
        this.physics.add.overlap(this.player, this.__goal, () => {
          if (typeof this.onGoalReached === 'function') this.onGoalReached();
        }, null, this);
      }
    } catch (e) {
      console.error('[ENGINE ERROR] Failed to bind goal overlap', e);
    }

    // Doors & Triggers
    const doorGates = (lvl.doors ?? []).map(d => {
      const g = spawnDoorGate(this, adapter, d.x, d.y, { width: d.w, height: d.h });
      g.__id = d.id || null;
      // Attach behaviours to door if provided
      const list = (d.behaviours || d.behaviors) || [];
      for (const b of list) {
        const name = b.name;
        if (!name) continue;
        const params = { ...b };
        delete params.name;
        const tick = registry.createBehaviour(name, this, g, params);
        if (typeof tick === 'function') this.__behaviourTicks.push(tick);
      }
      return g;
    });
    const triggerObjs = (lvl.triggers ?? []).map(tr => {
      const r = adapter.addStaticRect(tr.x, tr.y, tr.w, tr.h, 'trigger');
      r.setFillStyle(0xadd8e6, 0.4);
      r.__targets = tr.targets || []; return r; });

    // Movers
    const movers = (lvl.movers ?? []);
    // createMovers returns an object with updateFns and moverRects.
    const { updateFns: moverUpdates, moverRects } = createMovers(this, adapter, movers);

    // Collectibles
    const collectibles = (lvl.collectibles ?? []).map(o => spawnCollectible(this, adapter, o.x, o.y, { w:o.w, h:o.h }));

    // Custom entities: world modules may register entity types via
    // registry.registerEntityType().  A level can list these under
    // `entities` or `customEntities`.  Each definition must have a
    // `type` property; other properties are passed verbatim to the
    // factory.  After creation we attach any behaviours defined on
    // the definition.
    const customDefs = (lvl.entities || lvl.customEntities || []);
    const customEntities = [];
    for (const def of customDefs) {
      if (!def || !def.type) continue;
      try {
        const ent = registry.createEntity(def.type, this, adapter, def);
        if (ent) {
          customEntities.push(ent);
          const list = (def.behaviours || def.behaviors) || [];
          for (const b of list) {
            const name = b.name;
            if (!name) continue;
            const params = { ...b };
            delete params.name;
            const tick = registry.createBehaviour(name, this, ent, params);
            if (typeof tick === 'function') this.__behaviourTicks.push(tick);
          }
        }
      } catch (e) {
        console.warn('[MODDING] Error creating custom entity', def.type, e);
      }
    }

    // Enemies
    const enemies = (lvl.enemies ?? []).map(e => spawnEnemy(this, adapter, e.x, e.y, e));
    // Expose enemies array on the scene so world modules and systems can access
    this.enemies = enemies;
    // Attach behaviours to enemies
    enemies.forEach((ent, idx) => {
      const def = (lvl.enemies && lvl.enemies[idx]) || {};
      const list = (def.behaviours || def.behaviors) || [];
      for (const b of list) {
        const name = b.name;
        if (!name) continue;
        const params = { ...b };
        delete params.name;
        const tick = registry.createBehaviour(name, this, ent, params);
        if (typeof tick === 'function') this.__behaviourTicks.push(tick);
      }
    });

    // ---------------------------------------------------------------------
    // Tag assignment and interaction compilation
    //
    // Build a tagGroups map collecting all entities by tag.  Default
    // tags are assigned to common entity types.  Additional tags may
    // be supplied in the level definitions via a `tags` array on each
    // object.  Tags enable declarative interaction policies: the
    // engine will compile collision and overlap rules based on the
    // policy specified in pack.meta.  See policies/interaction.js.
    const tagGroups = {};
    function addTags(obj, tags) {
      if (!obj || !Array.isArray(tags)) return;
      tags.forEach(tag => {
        if (!tag) return;
        if (!tagGroups[tag]) tagGroups[tag] = [];
        tagGroups[tag].push(obj);
        // Attach tags on the object itself for debugging
        if (!Array.isArray(obj.__tags)) obj.__tags = [];
        obj.__tags.push(tag);
      });
    }
    // Player
    addTags(player, ['player', ...(lvl.player?.tags || [])]);
    // Static platforms
    platforms.forEach((plat, idx) => {
      const def = (lvl.platforms ?? [])[idx] || {};
      const tags = ['solid'];
      if (Array.isArray(def.tags)) tags.push(...def.tags);
      addTags(plat, tags);
    });
    // Moving platforms (movers) – treat as solid
    if (Array.isArray(moverRects)) {
      moverRects.forEach(rect => {
        addTags(rect, ['solid']);
      });
    }
    // Enemies
    enemies.forEach((enemy, idx) => {
      const def = (lvl.enemies ?? [])[idx] || {};
      const tags = ['enemy'];
      if (Array.isArray(def.tags)) tags.push(...def.tags);
      addTags(enemy, tags);
    });
    // Goal door
    if (goal) addTags(goal, ['goal']);
    // Checkpoints
    checkpoints.forEach((cp, idx) => {
      const def = (lvl.checkpoints ?? [])[idx] || {};
      const tags = ['checkpoint'];
      if (Array.isArray(def.tags)) tags.push(...def.tags);
      addTags(cp, tags);
    });
    // Kill zones: assign hazard tag, though default policy does not add a rule
    killZones.forEach((kz, idx) => {
      const def = (lvl.killZones ?? [])[idx] || {};
      const tags = ['hazard'];
      if (Array.isArray(def.tags)) tags.push(...def.tags);
      addTags(kz, tags);
    });
    // Custom entities – default to 'custom' if no tags
    customEntities.forEach((ent, idx) => {
      const def = customDefs[idx] || {};
      const tags = [];
      if (Array.isArray(def.tags)) tags.push(...def.tags);
      if (tags.length === 0) tags.push('custom');
      addTags(ent, tags);
    });
    // Compile interactions.  Derive base policy from meta and merge
    // overrides.  This call registers colliders and overlaps on the
    // adapter.  If the pack specifies no interaction policy the
    // classic_platformer preset is used.
    try {
      const basePol = getBaseInteractionPolicy(pack.meta);
      const overrides = pack.meta?.policyOverrides || null;
      const mergedPol = mergeInteractionPolicy(basePol, overrides);
      compileInteractions(this, adapter, tagGroups, mergedPol);
    } catch (e) {
      console.warn('[ENGINE] Interaction policy compilation error', e);
    }

    // Systems
    const moveSys = createMovementSystem(this, adapter, player);
    wireGoalSystem(this, adapter, player, goal);

    // Modding: initialise systems registered via world modules or pack meta.
    // meta.systems should be an array of { name, config } objects.  We
    // combine it with any defaults loaded by modules.  System instances
    // are stored on the scene and stepped each tick.
    try {
      const sysConfigs = (pack.meta && Array.isArray(pack.meta.systems)) ? pack.meta.systems : [];
      this.__systemInstances = registry.initSystems(this, sysConfigs);
    } catch (e) {
      console.warn('[MODDING] System init error', e);
    }

    // Simple multi-level progression
    const self = this;
    events.on('goal_reached', () => {
      const p = self._pack;
      if (p && Array.isArray(p.levels)) {
        const idx = p.__idx || 0;
        const next = idx + 1;
        if (next < p.levels.length) {
          self.scene.restart({ pack: { ...p, level: p.levels[next], __idx: next } });
          return;
        }
      }
    });
    createRespawnSystem(this, adapter, player, killZones, checkpoints);
    createTriggerSystem(this, adapter, player, triggerObjs, doorGates);

    // Simple camera follow
    this.cameras.main.startFollow(player, true, 0.12, 0.12);

    // Update loop refs
    this.__updateFns = [moveSys.update];
    if (Array.isArray(moverUpdates)) {
      this.__updateFns.push(...moverUpdates);
    }
    // ---------------------------------------------------------------------
    // Debug HUD: show player position, velocity and tick counter if enabled.
    // The HUD is enabled if engineConfig.debugHud is true or the URL
    // contains ?debugHud=1.  It runs via the update loop to remain
    // deterministic and avoid heavy computation.
    try {
      const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
      const debugHudFlag = engineConfig.debugHud || params.has('debugHud') || params.get('debugHud') === '1' || params.get('debugHud') === 'true';
      if (debugHudFlag) {
        const dbg = this.add.text(10, 10, '', { fontSize: '10px', color: '#ffffff', backgroundColor: 'rgba(0,0,0,0.5)', padding: { left: 4, right: 4, top: 2, bottom: 2 } }).setScrollFactor(0).setDepth(1000);
        this.__updateFns.push(() => {
          const body = player?.body;
          const velX = body && body.velocity ? body.velocity.x : 0;
          const velY = body && body.velocity ? body.velocity.y : 0;
          const ticks = this.registry.get('__ticks') || 0;
          dbg.setText(`x:${player.x.toFixed(1)} y:${player.y.toFixed(1)}\n` +
                      `vx:${velX.toFixed(1)} vy:${velY.toFixed(1)}\n` +
                      `ticks:${ticks}`);
        });
        // Show validation outcome if present and there are errors or warnings
        if (this.__validationOutcome) {
          const { schemaErrs = [], placementErrs = [], reachabilityWarns = [] } = this.__validationOutcome;
          const errMsgs = [...(schemaErrs || []), ...(placementErrs || [])];
          const warnMsgs = reachabilityWarns || [];
          if (errMsgs.length || warnMsgs.length) {
            const lines = [];
            if (errMsgs.length) lines.push('Errors:', ...errMsgs);
            if (warnMsgs.length) {
              if (lines.length) lines.push('');
              lines.push('Warnings:', ...warnMsgs);
            }
            const msg = lines.join('\n');
            const valText = this.add.text(10, 50, msg, { fontSize: '10px', color: '#ff6666', backgroundColor: 'rgba(32,32,32,0.7)', padding: { left: 4, right: 4, top: 2, bottom: 2 } }).setScrollFactor(0).setDepth(1000);
            // Do not update valText each frame; it's static.
          }
        }
      }
    } catch(e) {
      console.warn('[ENGINE] Failed to initialise debug HUD', e);
    }
    // Modding: HUD elements registered via world modules.  These run
    // after the built‑in HUD is created and may return per‑tick
    // callbacks.  Attach them to the scene for later updates.
    try {
      this.__hudUpdates = registry.createHudElements(this, adapter);
    } catch (e) {
      console.warn('[MODDING] HUD init error', e);
    }
    // Derive dynamic world bounds based on level geometry. Compute the extents of
    // all placed objects and set the Arcade physics world bounds accordingly.
    try {
      const objects = [
        { x: player.x, y: player.y, w: player.displayWidth, h: player.displayHeight },
        ...platforms.map(r => ({ x: r.x, y: r.y, w: r.displayWidth, h: r.displayHeight })),
        ...checkpoints.map(r => ({ x: r.x, y: r.y, w: r.displayWidth, h: r.displayHeight })),
        ...killZones.map(r => ({ x: r.x, y: r.y, w: r.displayWidth, h: r.displayHeight })),
        ...doorGates.map(r => ({ x: r.x, y: r.y, w: r.displayWidth, h: r.displayHeight })),
        ...collectibles.map(r => ({ x: r.x, y: r.y, w: r.displayWidth, h: r.displayHeight })),
        ...enemies.map(r => ({ x: r.x, y: r.y, w: r.displayWidth, h: r.displayHeight })),
        ...customEntities.map(r => ({ x: r.x, y: r.y, w: r.displayWidth ?? 24, h: r.displayHeight ?? 24 })),
      ];
      // include safe spawn and goal positions as objects too
      objects.push({ x: safeSpawn.x + 12, y: safeSpawn.y + 16, w: 24, h: 32 });
      objects.push({ x: lvl.goal.x + (goal.displayWidth/2 || 14), y: lvl.goal.y + (goal.displayHeight/2 || 21), w: goal.displayWidth || 28, h: goal.displayHeight || 42 });
      const xs = objects.map(o => o.x - o.w/2);
      const xe = objects.map(o => o.x + o.w/2);
      const ys = objects.map(o => o.y - o.h/2);
      const ye = objects.map(o => o.y + o.h/2);
      const minX = Math.min(...xs) - 64;
      const maxX = Math.max(...xe) + 64;
      const minY = Math.min(...ys) - 64;
      const maxY = Math.max(...ye) + 64;
      const worldWidth = Math.max(960, maxX - minX);
      const worldHeight = Math.max(540, maxY - minY);
      adapter.world.setBounds(minX, minY, worldWidth, worldHeight);
      this.cameras.main.setBounds(minX, minY, worldWidth, worldHeight);
    } catch(e) {
      console.warn('[ENGINE] Failed computing world bounds', e);
    }

    // Policies (if any gdd provided at pack.gdd)
    if (pack.gdd) applyPoliciesFromGDD(this, pack.gdd);

    events.emit('level_loaded', { level: this.scene.key });
    events.emit('ready', {});
  }

  update(time, delta) {
    // increment scene tick counter for deterministic wall/jump logic
    const ticks = (this.registry.get('__ticks') || 0) + 1;
    this.registry.set('__ticks', ticks);
    if (Phaser.Input.Keyboard.JustDown(this._pauseKey)) {
      const ui = this.scene.get('UI'); if (ui) ui.events.emit('show-pause');
      this.scene.pause();
    }

    // Fixed-step shim (very light): clamp delta
    const dt = Math.min(delta, 32);
    for (const fn of this.__updateFns) fn(time, dt);
    // Step custom behaviours
    if (Array.isArray(this.__behaviourTicks)) {
      for (const fn of this.__behaviourTicks) {
        try { fn(); } catch (e) { console.warn('[MODDING] Behaviour tick error', e); }
      }
    }
    // Step custom systems
    try {
      // Use imported Registry singleton here; do not reference local
      // variable `registry` in update() since it is out of scope.
      Registry.stepSystems(this, this.__systemInstances);
    } catch (e) {
      console.warn('[MODDING] System step error', e);
    }
    // Step custom HUD updates
    try {
      Registry.stepHudElements(this.__hudUpdates);
    } catch (e) {
      console.warn('[MODDING] HUD step error', e);
    }
  }

  /**
   * Called when the player reaches the goal. Emits a short message and either
   * restarts the scene with the next level or pauses the scene if no further
   * levels exist. This handler is idempotent: subsequent calls do nothing.
   */
  onGoalReached() {
    if (this.__goalDone) return;
    this.__goalDone = true;
    try {
      this.add.text(20, 40, 'Goal reached!', { fontSize: '18px', color: '#aaffaa' });
    } catch {}
    // Determine next level from the pack. If multiple levels are defined,
    // restart with the next one; otherwise pause and show completion.
    const p = this._pack;
    if (p && Array.isArray(p.levels)) {
      const idx = p.__idx || 0;
      const next = idx + 1;
      if (next < p.levels.length) {
        const nextLevel = p.levels[next];
        // preserve pack meta and levels array; update level and index
        const nextPack = { ...p, level: nextLevel, __idx: next };
        this.scene.restart({ pack: nextPack });
        return;
      }
    }
    // No more levels: pause and show final message
    try {
      this.scene.pause();
      this.add.text(20, 64, 'All levels complete', { fontSize: '16px', color: '#ccccff' });
    } catch {}
  }
}


/* __WALL_MOVEMENT_MOUNT__ */
import { mountWallMovement } from '../systems/addons/wall.js';
(function(){
  try {
    if (typeof LevelScene === 'function' && LevelScene.prototype && typeof LevelScene.prototype.create === 'function') {
      const _create = LevelScene.prototype.create;
      LevelScene.prototype.create = function(level){
        const res = _create.call(this, level);
        try { this.__wallAddon = mountWallMovement(this); } catch(e){}
        return res;
      };
      const _shutdown = LevelScene.prototype.shutdown;
      LevelScene.prototype.shutdown = function(){
        try { this.__wallAddon?.destroy?.(); } catch(e){}
        try { Registry.disposeSystems(this, this.__systemInstances); } catch(e){}
        if (typeof _shutdown === 'function') return _shutdown.call(this);
      };
    }
  } catch(e){}
})();

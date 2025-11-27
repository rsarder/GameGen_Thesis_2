// Extended registry for systems, entities, behaviours, actions, HUD elements and cutscenes.
//
// The registry provides a deterministic modding surface that world modules can
// interact with.  Modules may register new entity types, per‑entity
// behaviours, reusable actions, per‑tick systems, HUD elements and
// cutscene scripts.  Registration is done via functions exposed on the
// singleton below.  All registered callbacks run within the game
// engine's deterministic update loop: they receive the current scene
// and adapter and must not rely on global state or real time.

export const Registry = (() => {
  // Maps keyed by string name.  Each map stores a definition and will
  // overwrite on conflict; names are case‑sensitive.
  const entityTypes = new Map();
  const behaviours  = new Map();
  const actions     = new Map();
  const systems     = new Map();
  const hudElements = new Map();
  const cutscenes   = new Map();

  /**
   * Register a new entity type.  The spec must define a factory
   * function that creates and returns a Phaser GameObject.  The factory
   * is called with (scene, adapter, params).  Params come from the
   * level definition.  Example:
   *   registry.registerEntityType('NpcHealer', {
   *     factory: (scene, adapter, def) => { ... }
   *   });
   */
  function registerEntityType(name, spec) {
    if (!name || !spec || typeof spec.factory !== 'function') {
      throw new Error('Invalid entity type spec');
    }
    entityTypes.set(name, spec);
  }

  /**
   * Register a new behaviour.  The factory is called with
   * (scene, entity, params) and must return a function to be called
   * every tick or null.  Example:
   *   registry.registerBehaviour('BouncePad', (scene, entity, params) => {
   *     return () => { ... };
   *   });
   */
  function registerBehaviour(name, factory) {
    if (!name || typeof factory !== 'function') {
      throw new Error('Invalid behaviour');
    }
    behaviours.set(name, factory);
  }

  // Backwards compat alias for American spelling
  const registerBehavior = registerBehaviour;

  /**
   * Register a new action.  Actions are one‑shot functions invoked by
   * triggers or scripts.  They are called with (scene, params).  See
   * triggers API for built‑in actions.
   */
  function registerAction(name, fn) {
    if (!name || typeof fn !== 'function') {
      throw new Error('Invalid action');
    }
    actions.set(name, fn);
  }

  /**
   * Register a new system.  Systems are global per‑scene objects that
   * have optional lifecycle hooks: init(scene, config), step(scene) and
   * dispose(scene).  Systems are instantiated via the pack meta
   * `systems` array.  The returned value from init is passed to
   * dispose.  Example:
   *   registry.registerSystem('HealthSystem', {
   *     init(scene, cfg) { scene.health = { max: cfg.max, current: cfg.max }; },
   *     step(scene) { ... },
   *     dispose(scene) { ... }
   *   });
   */
  function registerSystem(name, spec) {
    if (!name || !spec) throw new Error('Invalid system');
    systems.set(name, spec);
  }

  /**
   * Register a HUD element.  The factory is called once per scene
   * after the built‑in HUD is created.  It receives (scene, adapter)
   * and may return an optional update function to be called every tick.
   * Example:
   *   registry.registerHudElement('HealthBar', (scene, adapter) => {
   *     const bar = scene.add.text(8, 8, 'HP', { fontSize:'12px' }).setScrollFactor(0);
   *     return () => { bar.text = `${scene.health.current}/${scene.health.max}`; };
   *   });
   */
  function registerHudElement(name, factory) {
    if (!name || typeof factory !== 'function') throw new Error('Invalid HUD element');
    hudElements.set(name, factory);
  }

  /**
   * Register a cutscene script.  A script is an arbitrary object
   * interpreted by a CutsceneSystem.  Modules are responsible for
   * registering a CutsceneSystem that knows how to execute scripts.
   */
  function registerCutscene(name, script) {
    if (!name || !script) throw new Error('Invalid cutscene');
    cutscenes.set(name, script);
  }

  // Query functions
  function getEntitySpec(name) { return entityTypes.get(name); }
  function getBehaviour(name) { return behaviours.get(name); }
  function getAction(name) { return actions.get(name); }
  function getSystemSpec(name) { return systems.get(name); }
  function getHudElement(name) { return hudElements.get(name); }
  function getCutscene(name) { return cutscenes.get(name); }

  /**
   * Create an entity of a registered type.  Returns the created
   * GameObject or null if unknown.  Built‑in entities should be
   * spawned via their own helpers instead of this registry.
   */
  function createEntity(name, scene, adapter, params) {
    const spec = entityTypes.get(name);
    if (!spec || typeof spec.factory !== 'function') return null;
    try {
      return spec.factory(scene, adapter, params || {});
    } catch (e) {
      console.warn('[MODDING] Entity factory error', name, e);
      return null;
    }
  }

  /**
   * Create a behaviour for a given entity.  Returns a per‑tick
   * callback or null.  Unknown behaviours return null silently.
   */
  function createBehaviour(name, scene, entity, params) {
    const factory = behaviours.get(name);
    if (!factory) return null;
    try {
      return factory(scene, entity, params || {});
    } catch (e) {
      console.warn('[MODDING] Behaviour factory error', name, e);
      return null;
    }
  }

  /**
   * Execute a registered action by name.  Unknown actions are
   * silently ignored.  Called with (scene, params).
   */
  function runAction(name, scene, params) {
    const fn = actions.get(name);
    if (!fn) return;
    try {
      fn(scene, params || {});
    } catch (e) {
      console.warn('[MODDING] Action error', name, e);
    }
  }

  /**
   * Initialise systems based on the provided config list.  Each entry
   * in the list should be { name: 'SystemName', config: {...} }.
   * Returns an array of system instances used by step/dispose.
   */
  function initSystems(scene, systemConfigs) {
    const instances = [];
    for (const cfg of (systemConfigs || [])) {
      const spec = systems.get(cfg.name);
      if (!spec) continue;
      try {
        const instance = spec.init ? spec.init(scene, cfg.config || {}) : undefined;
        instances.push({ spec, instance });
      } catch (e) {
        console.warn('[MODDING] System init error', cfg.name, e);
      }
    }
    return instances;
  }

  /**
   * Step all system instances.  Called once per tick by LevelScene.
   */
  function stepSystems(scene, systemInstances) {
    for (const sys of (systemInstances || [])) {
      try {
        if (sys.spec.step) sys.spec.step(scene, sys.instance);
      } catch (e) {
        console.warn('[MODDING] System step error', e);
      }
    }
  }

  /**
   * Dispose all system instances.  Called when the scene shuts down.
   */
  function disposeSystems(scene, systemInstances) {
    for (const sys of (systemInstances || [])) {
      try {
        if (sys.spec.dispose) sys.spec.dispose(scene, sys.instance);
      } catch (e) {
        console.warn('[MODDING] System dispose error', e);
      }
    }
  }

  /**
   * Create all registered HUD elements for a scene.  Returns an array
   * of update callbacks to be called every tick.  Each HUD factory
   * may return a function; undefined values are ignored.
   */
  function createHudElements(scene, adapter) {
    const updates = [];
    hudElements.forEach((factory, name) => {
      try {
        const fn = factory(scene, adapter);
        if (typeof fn === 'function') updates.push(fn);
      } catch (e) {
        console.warn('[MODDING] HUD element error', name, e);
      }
    });
    return updates;
  }

  /**
   * Step HUD element update callbacks each tick.
   */
  function stepHudElements(updates) {
    for (const fn of (updates || [])) {
      try { fn(); } catch (e) { console.warn('[MODDING] HUD update error', e); }
    }
  }

  // Preserve old names for backwards compatibility
  // Expose getBehavior as an alias for getBehaviour. We avoid defining
  // registerBehavior twice: the alias is created once near the top of this
  // module (via `const registerBehavior = registerBehaviour`).  Defining a
  // second function with the same name would cause a redeclaration error in
  // browsers, so we only provide the getter alias here.
  function getBehavior(name) { return getBehaviour(name); }

  return {
    registerEntityType,
    registerBehaviour,
    registerBehavior,
    registerAction,
    registerSystem,
    registerHudElement,
    registerCutscene,
    createEntity,
    createBehaviour,
    createBehavior: createBehaviour,
    runAction,
    initSystems,
    stepSystems,
    disposeSystems,
    createHudElements,
    stepHudElements,
    getEntitySpec,
    getBehaviour,
    getBehavior,
    getAction,
    getSystemSpec,
    getHudElement,
    getCutscene,
  };
})();
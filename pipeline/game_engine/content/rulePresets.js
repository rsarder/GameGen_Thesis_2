// Rule presets define common combinations of systems and HUD elements for
// typical platformer genres.  They act as suggestions: when a preset is
// specified via pack.meta.rulesPreset, its systems and hud arrays are
// merged into pack.meta.systems and pack.meta.hud.  Packs may
// override or extend these definitions freely.

export const rulePresets = {
  /**
   * Classic Mario‑style rules.  One hit kills the player; no health bar.
   * Recommended for simple levels where the challenge comes from
   * avoiding enemies and pits.  Lives are not tracked; death simply
   * respawns at the last checkpoint.
   */
  classic_mario: {
    systems: [],
    hud: []
  },

  /**
   * Metroidvania health system.  Provides a health bar with a
   * configurable maximum and integrates with the HealthSystem built
   * into the engine.  Death occurs when health reaches zero; the
   * player respawns at the last checkpoint with full health.
   */
  metroidvania_health: {
    systems: [
      { name: 'HealthSystem', config: { max: 6, lives: 0 } }
    ],
    hud: [
      { name: 'HealthBar', config: { x: 8, y: 8, width: 80, height: 8 } }
    ]
  },

  /**
   * One‑hit hero: the player dies instantly on any damage.  Useful for
   * highly technical levels where precision is paramount.  The HUD is
   * minimal; no health bar is displayed.
   */
  one_hit_hero: {
    systems: [
      { name: 'HealthSystem', config: { max: 1, lives: 0 } }
    ],
    hud: []
  },

  /**
   * Souls‑lite: provides a health pool and tracks a limited number of
   * lives.  When lives reach zero the pack reloads from the start.
   */
  soulslite: {
    systems: [
      { name: 'HealthSystem', config: { max: 8, lives: 3 } }
    ],
    hud: [
      { name: 'HealthBar', config: { x: 8, y: 8, width: 80, height: 8 } }
    ]
  }
};
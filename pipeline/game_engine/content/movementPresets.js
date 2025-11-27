// movementPresets.js
export const movementPresets = {
  classic: (cfg={}) => ({ runSpeed: cfg.runSpeed ?? 360, jumpSpeed: cfg.jumpSpeed ?? 600, maxAirJumps: cfg.maxAirJumps ?? 0, abilities: cfg.abilities ?? [], jump: Object.assign({ mode:'variable', holdMaxMs:140, cutGravityMul:2.0, fallGravityMul:1.3, bufferMs:120, coyoteMs:90 }, cfg.jump||{}) }),
  dashy: (cfg={}) => ({ runSpeed: cfg.runSpeed ?? 360, jumpSpeed: cfg.jumpSpeed ?? 580, maxAirJumps: cfg.maxAirJumps ?? 0, abilities: ['dash', ...(cfg.abilities||[])], jump: Object.assign({ mode:'variable', holdMaxMs:120, cutGravityMul:2.0, fallGravityMul:1.4, bufferMs:110, coyoteMs:90 }, cfg.jump||{}) }),
  doublejump: (cfg={}) => ({ runSpeed: cfg.runSpeed ?? 340, jumpSpeed: cfg.jumpSpeed ?? 560, maxAirJumps: 1, abilities: cfg.abilities ?? [], jump: Object.assign({ mode:'variable', holdMaxMs:130, cutGravityMul:2.0, fallGravityMul:1.25, bufferMs:120, coyoteMs:100 }, cfg.jump||{}) }),
  wallslide: (cfg={}) => ({ runSpeed: cfg.runSpeed ?? 340, jumpSpeed: cfg.jumpSpeed ?? 560, maxAirJumps: cfg.maxAirJumps ?? 0, abilities: ['wallSlide', ...(cfg.abilities||[])], jump: Object.assign({ mode:'variable', holdMaxMs:140, cutGravityMul:2.0, fallGravityMul:1.35, bufferMs:120, coyoteMs:100 }, cfg.jump||{}) })
};

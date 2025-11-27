// Engine configuration and flags (ESM).
// Note: Phaser should be loaded globally via <script> before this module.
export const engineConfig = {
  testMode: true,              // dev/test: warnings only; public: hard-fail on critical
  physics: "arcade",           // "arcade" | "matter" (adapter seam present; arcade default)
  hud: {
    debugBadges: true,         // show small corner badges for warnings/errors in testMode
  },
  fallbacks: {
    enabled: true,             // if false, engine won't auto-fallback (strict)
  },
  // When true, the LevelScene will display a debug HUD showing player
  // position, velocity and tick count. Can be toggled via ?debugHud=1
  // URL parameter or by setting engineConfig.debugHud = true before scene load.
  debugHud: false,
  defaults: {
    gravityY: 1300,
    runSpeed: 360,
    jumpSpeed: 600,
    maxAirJumps: 0,
    dashEnabled: false,
    coyoteTimeMs: 90,
    jumpBufferMs: 120,
    variableJump: true
  }
};


// game_engine/systems/addons/wall.js
// Arcade-friendly micro-implementation for wall slide/jump.
// Safe no-op if required fields are missing.
export function mountWallMovement(scene){
  const abilities = scene.__abilities || new Set();
  const hasWallSlide = abilities.has('wallSlide');
  const hasWallJump  = abilities.has('wallJump');
  if (!hasWallSlide && !hasWallJump) return { destroy(){} };

  const g = scene.physics && scene.physics.world ? scene.physics.world.gravity?.y || 800 : 800;
  const params = {
    slideGravityMul: 0.4,   // reduce gravity when sliding
    jumpPush: 220,          // horizontal impulse away from wall
    jumpSpeed: (scene.__level?.player?.jumpSpeed) || 560,
    coyoteMs: (scene.__level?.player?.jump?.coyoteMs) || 100
  };

  let lastWallDir = 0; // -1 touching left, +1 touching right
  let lastTouchTick = 0;

  function onUpdate(){
    const p = scene.player;
    if (!p || !p.body) return;
    const b = p.body;
    // Use deterministic tick counter instead of real time. Each scene update
    // increments __ticks by 1. Coyote durations are measured in ticks.
    const now = scene.registry.get('__ticks') || 0;

    // Detect wall contact (Arcade flags)
    const touchLeft = !!(b.blocked && b.blocked.left);
    const touchRight = !!(b.blocked && b.blocked.right);
    const onGround = !!(b.blocked && b.blocked.down);

    const input = scene.__inputState || {};
    const wantJump = !!input.jump;

    // Wall slide
    if (hasWallSlide && !onGround && (touchLeft || touchRight) && b.velocity.y > 0){
      b.setGravityY?.(g * params.slideGravityMul);
      lastWallDir = touchLeft ? -1 : +1;
      lastTouchTick = now;
    } else {
      // restore gravity
      b.setGravityY?.(g);
    }

    // Wall jump (buffered by coyote on wall)
    // Precompute coyote window in ticks (ms / ~16ms tick). Scene updates once per tick.
    const coyoteTicks = Math.ceil(params.coyoteMs / 16);
    const within = (now - lastTouchTick) <= coyoteTicks;
    if (hasWallJump && wantJump && within && !onGround){
      // Perform a wall jump: up and away
      b.velocity.y = -params.jumpSpeed;
      if (lastWallDir !== 0){
        b.velocity.x = params.jumpPush * -lastWallDir;
      }
      // consume one jump press to avoid repeats (simple debounce)
      scene.__consumedWallJumpAt = now;
    }
  }

  scene.events?.on?.('update', onUpdate);
  return { destroy(){ scene.events?.off?.('update', onUpdate); } };
}

import { engineConfig } from '../core/config.js';

function isGrounded(body) {
  return body.blocked.down || body.touching.down;
}

export function createMovementSystem(scene, adapter, player) {
  const cursors = scene.input.keyboard.createCursorKeys();
  const wasd = scene.input.keyboard.addKeys({W: 'W', A: 'A', S: 'S', D: 'D', SPACE: 'SPACE', SHIFT:'SHIFT'});
  const dashKey = wasd.SHIFT; // hoisted

  const ctrl = player.__ctrl;
  const abilities = (player.__abilities || {});
  const opts = {
    coyoteTimeMs: engineConfig.defaults.coyoteTimeMs ?? 0,
    jumpBufferMs: engineConfig.defaults.jumpBufferMs ?? 0,
    variableJump: engineConfig.defaults.variableJump ?? false,
  };

  let sinceGrounded = 9999;
  let bufferedJump = -9999;
  let dashCooldown = 0;
  const dashSpec = engineConfig.abilities && engineConfig.abilities.dash || { speedMult: 2.0, cooldownMs: 400 };
  let jumpHeld = false;

  // allow test harness to inject inputs
  scene.registry.set('__testInput__', { left:false, right:false, jump:false, dash:false });

  function readInputs() {
    const inj = scene.registry.get('__testInput__') || {};
    const left = (cursors.left.isDown || wasd.A.isDown) || !!inj.left;
    const right = (cursors.right.isDown || wasd.D.isDown) || !!inj.right;
    const jumpDown = (cursors.up.isDown || wasd.W.isDown || wasd.SPACE.isDown) || !!inj.jump;
    const jumpJust = Phaser.Input.Keyboard.JustDown(cursors.up) ||
                     Phaser.Input.Keyboard.JustDown(wasd.W) ||
                     Phaser.Input.Keyboard.JustDown(wasd.SPACE) ||
                     (!!inj.jump && !jumpHeld);
    const dashJust = Phaser.Input.Keyboard.JustDown(dashKey) || (!!inj.dash);
    jumpHeld = jumpDown;
    return { left, right, jumpDown, jumpJust, dashJust };
  }

  function update(time, delta) {
    const body = player.body;
    if (!body) return;

    // timers
    dashCooldown = Math.max(0, dashCooldown - delta);
    sinceGrounded += delta;

    // grounded tracking
    if (isGrounded(body)) {
      sinceGrounded = 0;
      ctrl.jumpsLeft = ctrl.maxAirJumps;
    }

    const { left, right, jumpDown, jumpJust, dashJust } = readInputs();

    // buffer jump press
    if (jumpJust) bufferedJump = 0;
    else bufferedJump += delta;

    // Horizontal move
    let vx = 0;
    if (left) vx -= ctrl.runSpeed;
    if (right) vx += ctrl.runSpeed;

    // Dashing (optional)
    if ((engineConfig.defaults.dashEnabled || abilities.dash) && dashJust && dashCooldown <= 0) {
      vx *= dashSpec.speedMult || 2.0;
      dashCooldown = dashSpec.cooldownMs || 400;
    }

    // Jump logic (coyote + buffer + multi-jump)
    const canCoyote = sinceGrounded <= (opts.coyoteTimeMs || 0);
    const canBuffered = bufferedJump <= (opts.jumpBufferMs || 0);

    const wantJump = (jumpJust || canBuffered) && (isGrounded(body) || canCoyote || ctrl.jumpsLeft > 0);
    if (wantJump) {
      if (isGrounded(body) || canCoyote) {
        body.setVelocityY(-ctrl.jumpSpeed);
        ctrl.jumpsLeft = ctrl.maxAirJumps;
      } else if (ctrl.jumpsLeft > 0) {
        body.setVelocityY(-ctrl.jumpSpeed);
        ctrl.jumpsLeft -= 1;
      }
      bufferedJump = 9999; // consume
    }

    // Variable jump height (cut if released early)
    if (opts.variableJump && !jumpDown && body.velocity.y < 0) {
      body.setVelocityY(body.velocity.y * 0.55);
    }

    body.setVelocityX(vx);

    // Clamp vertical velocity
    const maxFall = ctrl.jumpSpeed * 1.8;
    if (body.velocity.y > maxFall) body.setVelocityY(maxFall);
  }

  return { update };
}

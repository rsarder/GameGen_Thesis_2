import { engineConfig } from '../core/config.js';

export function spawnPlayer(scene, adapter, x, y, params={}) {
  // Ensure coordinates and sizes are finite numbers. Default to safe values
  // when invalid data is provided.
  const toNum = (v, def=0) => (typeof v === 'number' && Number.isFinite(v)) ? v : def;
  const w = toNum(params.width ?? 24, 24);
  const h = toNum(params.height ?? 32, 32);
  const px = toNum(x, 0);
  const py = toNum(y, 0);
  const color = 0x33ccff;
  const player = adapter.addDynamicRect(px, py, w, h, 'player', color);
  const body = player.body;

  // Player physics params
  const gravityY = params.gravityY ?? engineConfig.defaults.gravityY;
  scene.registry.set('gravityY', gravityY);
  const runSpeed = params.runSpeed ?? engineConfig.defaults.runSpeed;
  const jumpSpeed = params.jumpSpeed ?? engineConfig.defaults.jumpSpeed;
  const maxAirJumps = params.maxAirJumps ?? engineConfig.defaults.maxAirJumps;

  player.__ctrl = { runSpeed, jumpSpeed, maxAirJumps, jumpsLeft: maxAirJumps };
  const ab = (params.abilities || []);
  player.__abilities = {
    dash: ab.includes('dash'),
    doubleJump: ab.includes('doubleJump'),
    wallJump: ab.includes('wallJump'),
    glide: ab.includes('glide')
  };
  player.__kind = 'player';
  player.setDepth(10);

  return player;
}

import { engineConfig } from './config.js';
import { events } from './events.js';

const BADGE_ID = '__engine_debug_badges__';

function ensureBadgeRoot() {
  if (!engineConfig.hud.debugBadges) return null;
  let n = document.getElementById(BADGE_ID);
  if (!n) {
    n = document.createElement('div');
    n.id = BADGE_ID;
    Object.assign(n.style, {
      position: 'fixed', top: '8px', left: '8px', zIndex: 99999, fontFamily: 'monospace',
      display: 'flex', flexDirection: 'column', gap: '4px',
    });
    document.body.appendChild(n);
  }
  return n;
}

function addBadge(text, color) {
  const root = ensureBadgeRoot();
  if (!root) return;
  const b = document.createElement('div');
  Object.assign(b.style, {
    padding: '4px 6px', background: color, color: '#111', borderRadius: '4px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.2)', fontSize: '12px',
    border: '1px solid rgba(0,0,0,0.15)',
  });
  b.textContent = text;
  root.appendChild(b);
  // In non-test modes, remove the badge after a short duration. During test
  // mode we avoid setTimeout to keep determinism and because the badge
  // removal timing is irrelevant to simulation correctness.
  if (!engineConfig.testMode) {
    setTimeout(() => { b.remove(); }, 6000);
  }
}

export function warn(msg, payload) {
  console.warn('[ENGINE WARN]', msg, payload ?? '');
  addBadge(`WARN: ${msg}`, '#ffd166');
  events.emit('validation_warning', { msg, payload });
}

export function error(msg, payload) {
  console.error('[ENGINE ERROR]', msg, payload ?? '');
  addBadge(`ERROR: ${msg}`, '#ef476f');
  events.emit('validation_error', { msg, payload });
}

export function info(msg, payload) {
  console.log('[ENGINE]', msg, payload ?? '');
}

// Island Quest: collect coins 1-4 in order (arrow keys only), then run back to the arch. Times are kept in localStorage.
import { INK } from './sprite.js';
import { rect, glyph, DIGITS } from './draw.js';
import { sfx, music } from './audio.js';

const KEY = 'db.questScores';
const COIN_SPOTS = [[4, 12], [34, 9], [31, 21], [9, 21]]; // CV, Work, Projects, Blog islands
const FINISH = { x:14, y:3 };                             // the quest arch door

export const fmt = ms => (ms / 1000).toFixed(2) + 's';
export function loadScores() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } }
export function qualifies(ms) { const s = loadScores(); return s.length < 10 || ms < s[s.length - 1].ms; }
export function saveScore(name, ms) {
  const entry = { name:(name || '???').toUpperCase().slice(0, 3), ms, date:new Date().toISOString().slice(0, 10) };
  const all = [...loadScores(), entry].sort((a, b) => a.ms - b.ms).slice(0, 10);
  localStorage.setItem(KEY, JSON.stringify(all));
  return all.indexOf(entry);
}

// Pulsing halo, slowly turning pixel rays and twinkling sparkles around a coin.
function radiate(c, cx, cy, t, strength) {
  const A = c.globalAlpha, pulse = (Math.sin(t * 4) + 1) / 2;
  c.globalAlpha = A * (.18 + .14 * pulse) * Math.min(1, strength);
  c.fillStyle = '#ffe58a'; c.beginPath(); c.arc(cx, cy, 8 + pulse * 3 * strength, 0, Math.PI * 2); c.fill();
  const len = 2 + Math.round(pulse * 4 * strength);
  for (let k = 0; k < 8; k++) {
    const a = t * 1.1 + k * Math.PI / 4;
    for (let r = 0; r < len; r++) {
      c.globalAlpha = A * .8 * (1 - r / (len + 1)) * Math.min(1, strength);
      rect(c, Math.round(cx + Math.cos(a) * (10 + r)), Math.round(cy + Math.sin(a) * (10 + r)), 1, 1, '#fff3b0');
    }
  }
  for (let k = 0; k < 3; k++) {
    const ph = t * .9 + k / 3, p = ph % 1, seed = Math.floor(ph) * 7 + k * 13;
    const a = seed * 2.39996, d = 7 + (seed % 6), sx = Math.round(cx + Math.cos(a) * d), sy = Math.round(cy + Math.sin(a) * d);
    c.globalAlpha = A * Math.sin(p * Math.PI);
    rect(c, sx, sy, 1, 1, '#ffffff');
    if (p > .3 && p < .7) { rect(c, sx - 1, sy, 3, 1, '#ffffff'); rect(c, sx, sy - 1, 1, 3, '#ffffff'); }
  }
  c.globalAlpha = A;
}

/** ui: { tick(ms, collected), countdown(label|null), state(name), finish(ms) } */
export function createQuest(ui) {
  let state = 'idle', coins = [], next = 0, t0 = 0, countStart = 0, lastCount = null, clock = 0;
  const setState = s => { state = s; ui.state(s); };
  // Fresh set of coins for every run.
  const resetCoins = () => { coins.forEach(c => { c.got = false; }); next = 0; };
  return {
    get state() { return state; },
    get active() { return state === 'countdown' || state === 'running'; },
    attach(world) { coins = COIN_SPOTS.map(([x, y], i) => ({ n:i + 1, ...world.nearestWalkable(x, y), got:false })); },
    start(now) { resetCoins(); countStart = now; lastCount = null; setState('countdown'); },
    abort() { ui.countdown(null); music.setTempo(138); resetCoins(); setState('idle'); },
    update(now) {
      clock = now;
      if (state === 'countdown') {
        const left = 3 - Math.floor((now - countStart) / 700);
        const label = left > 0 ? String(left) : 'GO!';
        if (label !== lastCount) { lastCount = label; ui.countdown(label); sfx(left > 0 ? 'beep' : 'go'); }
        if (left <= 0) { t0 = now; music.setTempo(168); setState('running'); setTimeout(() => state === 'running' && ui.countdown(null), 600); }
      } else if (state === 'running') ui.tick(now - t0, next);
    },
    // Called by the world each time the avatar lands on a tile. Returning true suppresses door dialogs.
    arrive(x, y) {
      if (state !== 'running') return false;
      const c = coins[next];
      if (c && c.x === x && c.y === y) { c.got = true; next++; sfx('coin'); }
      else if (next === coins.length && x === FINISH.x && y === FINISH.y) {
        const ms = clock - t0; music.setTempo(138); resetCoins(); setState('done'); sfx('finish'); ui.finish(ms);
      }
      return true;
    },
    draw(c, t) {
      if (!this.active) return; // coins only exist during the quest
      coins.forEach((coin, i) => {
        if (coin.got) return;
        const isNext = state === 'running' && i === next;
        const cx = coin.x * 16 + 8, cy = coin.y * 16 + 7 + Math.round(Math.sin(t * 4 + i) * (isNext ? 2 : 1));
        const w = [10, 8, 6, 2, 6, 8][Math.floor(t * (isNext ? 8 : 4) + i) % 6];
        c.globalAlpha = state === 'running' && !isNext ? .55 : 1;
        radiate(c, cx, cy + 1, t + i * .7, isNext ? 1.5 : state === 'running' ? .5 : 1);
        c.fillStyle = 'rgba(0,0,0,.2)'; c.fillRect(cx - 4, coin.y * 16 + 13, 8, 2);
        rect(c, cx - w / 2 - 1, cy - 5, w + 2, 12, INK); rect(c, cx - w / 2, cy - 6, w, 14, INK);
        rect(c, cx - w / 2, cy - 5, w, 12, '#d99a1e'); if (w > 2) rect(c, cx - w / 2 + 1, cy - 4, w - 2, 10, '#f5c542');
        if (w >= 8) { glyph(c, DIGITS[coin.n], cx - 1, cy - 2, '#8a5a00'); rect(c, cx - w / 2 + 1, cy - 4, 1, 3, '#fff3b0'); }
        if (isNext) { const by = cy - 14 + Math.round(Math.sin(t * 8) * 2); rect(c, cx - 3, by, 7, 1, '#ffd75e'); rect(c, cx - 2, by + 1, 5, 1, '#ffd75e'); rect(c, cx - 1, by + 2, 3, 1, '#ffd75e'); rect(c, cx, by + 3, 1, 1, '#ffd75e'); }
        c.globalAlpha = 1;
      });
      if (state === 'running' && next === coins.length) { // point at the finish
        const cx = FINISH.x * 16 + 8, by = FINISH.y * 16 - 26 + Math.round(Math.sin(t * 8) * 2);
        rect(c, cx - 3, by, 7, 1, '#ffd75e'); rect(c, cx - 2, by + 1, 5, 1, '#ffd75e'); rect(c, cx - 1, by + 2, 3, 1, '#ffd75e'); rect(c, cx, by + 3, 1, 1, '#ffd75e');
      }
    },
  };
}

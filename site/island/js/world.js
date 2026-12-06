// The island world: tile map, buildings, avatar movement (keyboard + click-to-run with BFS pathfinding).
import { INK, drawAvatar } from './sprite.js';
import { hh, box, rect, glyph, GL, gable, door, smoke, palm, grassTile, waterTile, flag } from './draw.js';

export const T = 16, W = 40, H = 24;
const DX = { left:-1, right:1, up:0, down:0 }, DY = { left:0, right:0, up:-1, down:1 };
const WALK = new Set(['g', 's', 'r', 'd']);

export const PLACES = [
  { id:'cv',    label:'CV', sub:'download', rect:{ x:5, y:7, w:3, h:4 }, door:{ x:6, y:10 }, labelY:5.2 },
  { id:'work',  label:'Work', sub:'experience', rect:{ x:29, y:2, w:5, h:5 }, door:{ x:31, y:6 }, labelY:1.3 },
  { id:'quiz',  label:'quizquiz.co', rect:{ x:27, y:16, w:3, h:3 }, door:{ x:28, y:18 } },
  { id:'pace',  label:'Race Pace Time', rect:{ x:30, y:16, w:3, h:3 }, door:{ x:31, y:18 }, labelY:14.8 },
  { id:'bin',   label:'binthere.world', rect:{ x:33, y:16, w:3, h:3 }, door:{ x:34, y:18 } },
  { id:'blog',  label:'Blog', sub:'build in public', rect:{ x:6, y:17, w:4, h:3 }, door:{ x:8, y:19 } },
  { id:'quest', label:'Quest', sub:'race the islands', rect:{ x:13, y:2, w:3, h:2 }, door:{ x:14, y:3 }, labelY:1.1 },
];

function buildGrid() {
  const g = Array.from({ length:H }, () => Array(W).fill('w'));
  const dist = (x, y, cx, cy) => Math.hypot(x - cx, y - cy) + (hh(x, y) % 100) / 180;
  const island = (cx, cy, r) => {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (dist(x, y, cx, cy) < r + .9 && g[y][x] === 'w') g[y][x] = 's';
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (dist(x, y, cx, cy) < r - .3) g[y][x] = 'g';
  };
  island(20, 13, 3.3); island(6, 10, 3.3); island(31, 6, 4.2); island(31, 19, 5.2); island(8, 19, 3.3); island(14, 4, 2.6);
  const seg = (ax, ay, bx, by) => { const sx = Math.sign(bx - ax), sy = Math.sign(by - ay); let x = ax, y = ay;
    for (;;) { if (g[y][x] === 'w') g[y][x] = 'r'; if (x === bx && y === by) break; x += sx; y += sy; } };
  const bridge = (x0, y0, x1, y1, vFirst) => { if (vFirst) { seg(x0, y0, x0, y1); seg(x0, y1, x1, y1); } else { seg(x0, y0, x1, y0); seg(x1, y0, x1, y1); } };
  bridge(20, 12, 6, 10); bridge(20, 12, 8, 17); bridge(20, 13, 31, 20, true); bridge(20, 13, 31, 6, true); bridge(20, 6, 14, 4);
  [[22, 11], [17, 15], [9, 8], [3, 11], [35, 8], [27, 4], [10, 21], [36, 21], [28, 22], [16, 5]]
    .forEach(([x, y]) => { if (g[y][x] === 'g' || g[y][x] === 's') g[y][x] = 't'; });
  PLACES.forEach(p => { for (let y = p.rect.y; y < p.rect.y + p.rect.h; y++) for (let x = p.rect.x; x < p.rect.x + p.rect.w; x++) g[y][x] = 'b'; });
  PLACES.forEach(p => { g[p.door.y][p.door.x] = 'd'; });
  return g;
}

/**
 * hooks: { onDoor(place), blockClicks(), frozen(), arrive(x, y) -> true to skip door, draw(c, t), speed() }
 */
export function createWorld(hooks) {
  const g = buildGrid();
  const doors = {}; PLACES.forEach(p => { doors[p.door.x + ',' + p.door.y] = p; });
  const ok = (x, y) => x >= 0 && y >= 0 && x < W && y < H && WALK.has(g[y][x]);
  const START = { x:21, y:14 };
  const pl = { tx:START.x, ty:START.y, dir:'down', moving:false, prog:0, path:[], goal:null, from:null, to:null, viaKeys:false, runSpeed:22 };

  function bfs(sx, sy, gx, gy) {
    const key = (x, y) => y * W + x, prev = new Map([[key(sx, sy), -1]]), q = [[sx, sy]];
    while (q.length) { const [x, y] = q.shift(); if (x === gx && y === gy) break;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy;
        if (!ok(nx, ny) || prev.has(key(nx, ny))) continue; prev.set(key(nx, ny), key(x, y)); q.push([nx, ny]); } }
    if (!prev.has(key(gx, gy))) return null;
    const out = []; let k = key(gx, gy); while (k !== key(sx, sy)) { out.unshift({ x:k % W, y:Math.floor(k / W) }); k = prev.get(k); }
    return out;
  }
  function goTo(x, y, place) {
    const from = pl.moving ? pl.to : { x:pl.tx, y:pl.ty }; // finish the current step first
    const p = bfs(from.x, from.y, x, y);
    if (!p) return;
    pl.path = p; pl.goal = place || null; pl.runSpeed = Math.max(22, p.length / 0.9);
    if (!p.length && !pl.moving && place) hooks.onDoor(place);
  }
  const pos = () => { const a = pl.moving ? pl.from : { x:pl.tx, y:pl.ty }, b = pl.moving ? pl.to : a, k = pl.moving ? pl.prog : 0;
    return { x:(a.x + (b.x - a.x) * k + .5) * T, y:(a.y + (b.y - a.y) * k + 1) * T - 1 }; };

  const places = PLACES.map(p => ({ ...p, lx:(p.rect.x + p.rect.w / 2) * T, ly:(p.labelY ?? p.rect.y) * T - 4 }));

  return {
    size:[W * T, H * T], places, ok,
    tile:() => ({ x:pl.tx, y:pl.ty }),
    // nearest walkable tile to (x, y), searching outwards
    nearestWalkable(x, y) { for (let r = 0; r < 8; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (ok(x + i, y + j)) return { x:x + i, y:y + j }; return null; },
    reset() { Object.assign(pl, { path:[], goal:null }); },
    walkTo(p) { if (hooks.blockClicks()) return; goTo(p.door.x, p.door.y, places.find(q => q.id === p.id)); },
    click(mx, my) {
      if (hooks.blockClicks()) return;
      const x = Math.floor(mx / T), y = Math.floor(my / T);
      const hit = places.find(p => x >= p.rect.x && x < p.rect.x + p.rect.w && y >= p.rect.y && y < p.rect.y + p.rect.h);
      if (hit) return goTo(hit.door.x, hit.door.y, hit);
      if (ok(x, y)) goTo(x, y, null);
    },
    labelPos:p => ({ x:p.lx, y:p.ly }),
    isNear:p => Math.abs(p.door.x - pl.tx) + Math.abs(p.door.y - pl.ty) <= 2,
    focus:() => pos(),
    enter() { const d = doors[pl.tx + ',' + pl.ty]; if (d) hooks.onDoor(d); },
    update(dt, heldDir, paused) {
      if (pl.moving) {
        pl.prog += dt * (hooks.speed() || (pl.viaKeys ? 7.5 : pl.runSpeed));
        if (pl.prog >= 1) {
          pl.tx = pl.to.x; pl.ty = pl.to.y; pl.moving = false;
          const handled = hooks.arrive(pl.tx, pl.ty);
          const d = doors[pl.tx + ',' + pl.ty];
          if (!pl.path.length) { if (!handled && d && ((pl.goal && pl.goal.id === d.id) || pl.viaKeys)) hooks.onDoor(d); pl.goal = null; }
        }
      }
      if (pl.moving || paused || hooks.frozen()) return;
      const d = heldDir(); let next = null;
      if (d) { pl.path = []; pl.goal = null; pl.dir = d; const n = { x:pl.tx + DX[d], y:pl.ty + DY[d] }; if (ok(n.x, n.y)) { next = n; pl.viaKeys = true; } }
      else if (pl.path.length) { next = pl.path.shift(); pl.viaKeys = false; }
      if (next) {
        const dx = next.x - pl.tx, dy = next.y - pl.ty;
        pl.dir = dx > 0 ? 'right' : dx < 0 ? 'left' : dy < 0 ? 'up' : 'down';
        pl.from = { x:pl.tx, y:pl.ty }; pl.to = next; pl.prog = 0; pl.moving = true;
      }
    },
    draw(c, t) {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) drawTile(c, g, x, y, t);
      drawObjects(c, g, t);
      hooks.draw(c, t);
      const p = pos(); drawAvatar(c, p.x, p.y, pl.dir, pl.moving, t, pl.moving && !pl.viaKeys);
      drawPlane(c, t);
    },
  };
}

/* ---------------- rendering ---------------- */
function drawTile(c, g, x, y, t) {
  const ch = g[y][x], X = x * T, Y = y * T;
  if (ch === 'w' || ch === 'r') {
    waterTile(c, g, x, y, t, '#2f7fc0');
    if (ch !== 'r') return;
    const land = v => 'rsgdtb'.includes(v || 'w');
    const horiz = land(g[y][x - 1]) && land(g[y][x + 1]) && !(g[y - 1] && g[y - 1][x] === 'r');
    if (horiz) { rect(c, X, Y + 3, 16, 10, INK); for (let i = 0; i < 16; i += 4) rect(c, X + i, Y + 4, 3, 8, '#b07a45'); rect(c, X, Y + 3, 16, 1, '#6b4428'); rect(c, X, Y + 12, 16, 1, '#6b4428'); }
    else { rect(c, X + 3, Y, 10, 16, INK); for (let i = 0; i < 16; i += 4) rect(c, X + 4, Y + i, 8, 3, '#b07a45'); rect(c, X + 3, Y, 1, 16, '#6b4428'); rect(c, X + 12, Y, 1, 16, '#6b4428'); }
    return;
  }
  if (ch === 's' || ch === 't') { rect(c, X, Y, 16, 16, '#efd9a0'); if (hh(x, y) % 3 === 0) rect(c, X + hh(x, y) % 12, Y + 4 + hh(x, y) % 9, 2, 1, '#d8bd7c'); return; }
  grassTile(c, x, y, '#74b860');
}

const P = id => PLACES.find(p => p.id === id);
function drawObjects(c, g, t) {
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (g[y][x] === 't') palm(c, x * T, y * T, t);
  // CV — lighthouse
  let R = P('cv').rect, X = R.x * T, Y = R.y * T, dx = P('cv').door.x * T;
  box(c, X + 12, Y + 14, 24, 50, '#f4f1ea'); for (let yy = Y + 20; yy < Y + 60; yy += 12) rect(c, X + 12, yy, 24, 6, '#d8433a');
  box(c, X + 8, Y + 10, 32, 4, '#3a3d4a'); box(c, X + 15, Y - 2, 18, 12, Math.floor(t * 2) % 2 ? '#ffe08a' : '#f5c84a'); box(c, X + 13, Y - 6, 22, 4, '#d8433a');
  c.globalAlpha = .18; c.fillStyle = '#fff6c0'; c.beginPath(); const a = t * 1.3;
  c.moveTo(X + 24, Y + 4); c.lineTo(X + 24 + Math.cos(a) * 70, Y + 4 + Math.sin(a) * 30 - 14); c.lineTo(X + 24 + Math.cos(a) * 70, Y + 4 + Math.sin(a) * 30 + 14); c.fill(); c.globalAlpha = 1;
  door(c, dx + 4, Y + 52, '#3a3d4a');
  // Work — little city with a crane (next chapter under construction)
  R = P('work').rect; X = R.x * T; Y = R.y * T; dx = P('work').door.x * T;
  box(c, X + 2, Y - 10, 28, 90, '#4a6b8f');
  for (let yy = Y - 4; yy < Y + 64; yy += 8) for (let xx = X + 6; xx < X + 28; xx += 7) rect(c, xx, yy, 4, 5, (hh(xx, yy) + Math.floor(t / 2)) % 5 === 0 ? '#ffe08a' : '#9fd0ea');
  box(c, X + 50, Y + 10, 28, 70, '#b5523b');
  for (let yy = Y + 16; yy < Y + 66; yy += 8) for (let xx = X + 54; xx < X + 76; xx += 7) rect(c, xx, yy, 4, 5, (hh(xx, yy) + Math.floor(t / 2)) % 4 === 0 ? '#ffe08a' : '#f2c9a5');
  box(c, X + 30, Y + 40, 20, 40, '#e8e2d0'); box(c, dx + 2, Y + 66, 12, 14, '#bde4f4');
  rect(c, X + 16, Y - 22, 1, 12, INK); rect(c, X + 15, Y - 24, 3, 2, Math.floor(t * 2) % 2 ? '#ff5a4f' : '#7a2a26');
  rect(c, X + 72, Y - 26, 2, 36, '#e9b93f'); rect(c, X + 56, Y - 26, 30, 2, '#e9b93f'); rect(c, X + 60 + Math.round(Math.sin(t) * 6), Y - 24, 1, 10, INK);
  // Passion project huts
  [['quiz', '#e9b93f', '#c99a2a', GL.q, '#5a3b00'], ['pace', '#ff8a4c', '#d96a30', GL.watch, '#5a1e00'], ['bin', '#5fbf7a', '#449a5d', GL.globe, '#0e3d22']].forEach(([id, r1, r2, gl, gc]) => {
    const p = P(id), X = p.rect.x * T, Y = p.rect.y * T, dx = p.door.x * T;
    box(c, X + 4, Y + 22, 40, 26, '#e9dcc0'); gable(c, X + 1, Y + 4, 46, 18, r1, r2); door(c, dx + 4, Y + 36);
    box(c, X + 7, Y + 26, 9, 9, '#fff6dd'); glyph(c, gl, X + 9, Y + 27, gc);
  });
  // Blog — tent and campfire
  R = P('blog').rect; X = R.x * T; Y = R.y * T;
  for (let i = 0; i < 26; i++) { rect(c, X + 30 - i, Y + 10 + i, i * 2 + 1, 1, INK); rect(c, X + 31 - i, Y + 10 + i, i * 2 - 1, 1, i % 6 < 3 ? '#e2794c' : '#c9603a'); }
  rect(c, X + 27, Y + 22, 8, 14, '#3a2618');
  const fx = X + 54, fy = Y + 34, fl = Math.floor(t * 8) % 3;
  rect(c, fx - 6, fy + 4, 14, 3, '#6b4428'); rect(c, fx - 2, fy - 4 - fl, 6, 8 + fl, '#ff9b30'); rect(c, fx, fy - 7 - fl, 2, 6, '#ffd75e'); smoke(c, fx, fy - 10, t);
  // Quest — start/finish arch with chequered banner
  R = P('quest').rect; X = R.x * T; Y = R.y * T;
  box(c, X + 4, Y + 2, 3, 30, '#c9a06a'); box(c, X + 41, Y + 2, 3, 30, '#c9a06a');
  box(c, X + 2, Y, 44, 10, '#f6f0e1');
  for (let i = 0; i < 22; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) rect(c, X + 2 + i * 2, Y + 3 + j * 2, 2, 2, INK);
  flag(c, X + 5, Y - 14, t); flag(c, X + 42, Y - 14, t + .3);
}

function drawPlane(c, t) {
  const cyc = 18, p = (t % cyc) / cyc; if (p > .55) return;
  const x = -40 + p / .55 * 720, y = 70 + Math.sin(p * 6) * 6;
  c.globalAlpha = .2; rect(c, x - 10, y + 60, 26, 3, INK); c.globalAlpha = 1;
  box(c, x - 12, y, 26, 5, '#f4f1ea'); rect(c, x + 14, y + 1, 3, 3, '#7fb3d5'); box(c, x - 2, y - 6, 6, 17, '#dfe4ea'); box(c, x - 13, y - 4, 3, 6, '#d8433a');
  rect(c, x - 16, y + 2, 4, 1, INK); box(c, x - 66, y - 2, 50, 9, '#ffd75e'); for (let i = 0; i < 8; i++) rect(c, x - 62 + i * 6, y + 1, 4, 3, INK);
}

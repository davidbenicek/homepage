// The island world: tile map, buildings, avatar movement (keyboard + click-to-run with BFS pathfinding).
import { INK, drawAvatar } from './sprite.js';
import { hh, box, rect, glyph, GL, gable, door, smoke, palm, grassTile, waterTile, flag } from './draw.js';

export const T = 16, W = 40, H = 24;
const DX = { left:-1, right:1, up:0, down:0 }, DY = { left:0, right:0, up:-1, down:1 };
const WALK = new Set(['g', 's', 'r', 'd']);

export const PLACES = [
  { id:'cv',    label:'CV', sub:'download', rect:{ x:5, y:7, w:3, h:4 }, door:{ x:6, y:10 }, labelY:5.2 },
  { id:'work',  label:'Work', sub:'experience', rect:{ x:29, y:2, w:5, h:5 }, door:{ x:31, y:6 }, labelY:1.3 },
  { id:'quiz',  label:'quizquiz.co', rect:{ x:26, y:16, w:3, h:3 }, door:{ x:27, y:18 } },
  { id:'pace',  label:'Race Pace Time', rect:{ x:29, y:16, w:3, h:3 }, door:{ x:30, y:18 }, labelY:14.7 },
  { id:'bin',   label:'BeenThere.World', rect:{ x:32, y:16, w:3, h:3 }, door:{ x:33, y:18 } },
  { id:'sorta', label:'SortaFluent', rect:{ x:35, y:16, w:3, h:3 }, door:{ x:36, y:18 }, labelY:14.7 },
  { id:'blog',  label:'Blog', soon:true, rect:{ x:9, y:17, w:4, h:3 }, door:{ x:11, y:19 }, entryX:-9, entryDY:-12 }, // tent opening sits left of the tile centre
  { id:'langs', label:'Languages', rect:{ x:3, y:17, w:1, h:1 }, door:{ x:3, y:16 }, labelY:15.2, entryOff:1, entryDY:-8 }, // signpost covers its own door tile
  { id:'edu',   label:'Education', rect:{ x:38, y:9, w:1, h:1 }, door:{ x:38, y:10 }, labelY:7.7 },
  { id:'quest', label:'Quest', sub:'race the islands', rect:{ x:13, y:2, w:3, h:2 }, door:{ x:14, y:3 }, labelY:1.1 },
];

function buildGrid() {
  const g = Array.from({ length:H }, () => Array(W).fill('w'));
  const dist = (x, y, cx, cy) => Math.hypot(x - cx, y - cy) + (hh(x, y) % 100) / 180;
  const island = (cx, cy, r) => {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (dist(x, y, cx, cy) < r + .9 && g[y][x] === 'w') g[y][x] = 's';
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (dist(x, y, cx, cy) < r - .3) g[y][x] = 'g';
  };
  island(20, 13, 3.3); island(6, 10, 3.3); island(31, 6, 4.2); island(31, 19, 5.2); island(27, 18, 3); island(35, 18, 3.3); island(11, 19, 3.3); island(14, 4, 2.6);
  island(3, 17, 1.4); island(38, 10, 1.3); // tiny Languages + Education islets
  // (the two extra blobs at 27,18 and 35,18 stretch the projects island to fit four huts)
  const seg = (ax, ay, bx, by) => { const sx = Math.sign(bx - ax), sy = Math.sign(by - ay); let x = ax, y = ay;
    for (;;) { if (g[y][x] === 'w') g[y][x] = 'r'; if (x === bx && y === by) break; x += sx; y += sy; } };
  const bridge = (x0, y0, x1, y1, vFirst) => { if (vFirst) { seg(x0, y0, x0, y1); seg(x0, y1, x1, y1); } else { seg(x0, y0, x1, y0); seg(x1, y0, x1, y1); } };
  bridge(20, 12, 6, 10); bridge(20, 12, 11, 17); bridge(20, 13, 31, 20, true); bridge(20, 13, 31, 6, true); bridge(20, 6, 14, 4); bridge(3, 12, 3, 15, true); bridge(34, 9, 37, 9);
  [[22, 11], [17, 15], [9, 8], [3, 11], [35, 8], [27, 4], [13, 21], [36, 21], [28, 22], [16, 5]]
    .forEach(([x, y]) => { if (g[y][x] === 'g' || g[y][x] === 's') g[y][x] = 't'; });
  PLACES.forEach(p => { for (let y = p.rect.y; y < p.rect.y + p.rect.h; y++) for (let x = p.rect.x; x < p.rect.x + p.rect.w; x++) g[y][x] = 'b'; });
  PLACES.forEach(p => { g[p.door.y][p.door.x] = 'd'; });
  return g;
}

/**
 * hooks: { onDoor(place), onAvatar(), step(kind), blockClicks(), frozen(), arrive(x, y) -> true to skip door, draw(c, t), speed() }
 */
export function createWorld(hooks) {
  const g = buildGrid();
  const doors = {}; PLACES.forEach(p => { doors[p.door.x + ',' + p.door.y] = p; });
  const ok = (x, y) => x >= 0 && y >= 0 && x < W && y < H && WALK.has(g[y][x]);
  const START = { x:21, y:14 };
  const pl = { tx:START.x, ty:START.y, dir:'down', moving:false, prog:0, path:[], goal:null, from:null, to:null, viaKeys:false, runSpeed:22, wet:0 };
  // Swimming: click-runs may cut straight across the sea. Keys stay on land (so the keys-only quest has no shortcuts),
  // except to climb back out if you are already in the water.
  const sea = (x, y) => x >= 0 && y >= 0 && x < W && y < H && g[y][x] === 'w';
  const swimOk = (x, y) => ok(x, y) || sea(x, y);

  function bfs(sx, sy, gx, gy, pass = ok) {
    const key = (x, y) => y * W + x, prev = new Map([[key(sx, sy), -1]]), q = [[sx, sy]];
    while (q.length) { const [x, y] = q.shift(); if (x === gx && y === gy) break;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy;
        if (!pass(nx, ny) || prev.has(key(nx, ny))) continue; prev.set(key(nx, ny), key(x, y)); q.push([nx, ny]); } }
    if (!prev.has(key(gx, gy))) return null;
    const out = []; let k = key(gx, gy); while (k !== key(sx, sy)) { out.unshift({ x:k % W, y:Math.floor(k / W) }); k = prev.get(k); }
    return out;
  }
  function goTo(x, y, place) {
    const from = pl.moving ? pl.to : { x:pl.tx, y:pl.ty }; // finish the current step first
    let p = bfs(from.x, from.y, x, y);
    if (!hooks.speed()) { // not questing: take the plunge when swimming is clearly quicker
      const swim = line(from.x, from.y, x, y) || bfs(from.x, from.y, x, y, swimOk);
      if (swim && (!p || swim.length + 2 < p.length)) p = swim;
    }
    if (!p) return;
    pl.path = p; pl.goal = place || null; pl.runSpeed = Math.max(22, p.length / 0.9);
    if (!p.length && !pl.moving && place) hooks.onDoor(place);
  }
  // Straight run of tiles from a to b (diagonal steps allowed); null if a building or tree is in the way.
  function line(sx, sy, gx, gy) {
    const out = [], dx = Math.abs(gx - sx), dy = -Math.abs(gy - sy), stx = Math.sign(gx - sx), sty = Math.sign(gy - sy);
    let x = sx, y = sy, err = dx + dy;
    while (x !== gx || y !== gy) { const e2 = 2 * err; if (e2 >= dy) { err += dy; x += stx; } if (e2 <= dx) { err += dx; y += sty; } if (!swimOk(x, y)) return null; out.push({ x, y }); }
    return out;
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
      const a = pos(); // clicking the avatar itself makes him talk
      if (Math.abs(mx - a.x) <= 9 && my >= a.y - 26 && my <= a.y + 2) return hooks.onAvatar();
      const x = Math.floor(mx / T), y = Math.floor(my / T);
      const hit = places.find(p => x >= p.rect.x && x < p.rect.x + p.rect.w && y >= p.rect.y && y < p.rect.y + p.rect.h);
      if (hit) return goTo(hit.door.x, hit.door.y, hit);
      if (swimOk(x, y)) goTo(x, y, null);
    },
    labelPos:p => ({ x:p.lx, y:p.ly }),
    isNear:p => Math.abs(p.door.x - pl.tx) + Math.abs(p.door.y - pl.ty) <= 2,
    focus:() => pos(),
    enter() { const d = doors[pl.tx + ',' + pl.ty]; if (d) hooks.onDoor(d); },
    update(dt, heldDir, paused) {
      if (pl.wet > 0 && !sea(pl.tx, pl.ty)) pl.wet = Math.max(0, pl.wet - dt);
      if (pl.moving) {
        const spd = hooks.speed() || (pl.viaKeys ? 7.5 : pl.runSpeed);
        pl.prog += dt * (sea(pl.to.x, pl.to.y) ? Math.min(spd * .55, 13) : spd); // swimming is slower than sprinting
        if (pl.prog >= 1) {
          pl.tx = pl.to.x; pl.ty = pl.to.y; pl.moving = false;
          const running = !pl.viaKeys && !hooks.speed(), inSea = sea(pl.tx, pl.ty);
          if (inSea) pl.wet = 15; // dripping for 15s after climbing out
          hooks.step(inSea ? 'swim' : pl.wet > 0 ? 'wet' : running ? 'run' : 'walk');
          const handled = hooks.arrive(pl.tx, pl.ty);
          const d = doors[pl.tx + ',' + pl.ty];
          if (!pl.path.length) { if (!handled && d && ((pl.goal && pl.goal.id === d.id) || pl.viaKeys)) hooks.onDoor(d); pl.goal = null; }
        }
      }
      if (pl.moving || paused || hooks.frozen()) return;
      const d = heldDir(); let next = null;
      if (d) { pl.path = []; pl.goal = null; pl.dir = d; const n = { x:pl.tx + DX[d], y:pl.ty + DY[d] }; if (ok(n.x, n.y) || (!hooks.speed() && sea(pl.tx, pl.ty) && swimOk(n.x, n.y))) { next = n; pl.viaKeys = true; } }
      else if (pl.path.length) { next = pl.path.shift(); pl.viaKeys = false; }
      if (next) {
        const dx = next.x - pl.tx, dy = next.y - pl.ty;
        pl.dir = dx > 0 ? 'right' : dx < 0 ? 'left' : dy < 0 ? 'up' : 'down';
        pl.from = { x:pl.tx, y:pl.ty }; pl.to = next; pl.prog = 0; pl.moving = true;
      }
    },
    draw(c, t) {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) drawTile(c, g, x, y, t);
      drawEntrances(c, g, t, pl);
      drawObjects(c, g, t);
      hooks.draw(c, t);
      const p = pos(), here = pl.moving && pl.prog > .5 ? pl.to : pl.moving ? pl.from : { x:pl.tx, y:pl.ty };
      if (sea(here.x, here.y)) drawSwimmer(c, p, pl, t);
      else { drawAvatar(c, p.x, p.y, pl.dir, pl.moving, t, pl.moving && !pl.viaKeys); if (pl.wet > 0) drawDrips(c, p, pl.wet, t); }
      drawPlane(c, t);
    },
  };
}

/* ---------------- rendering ---------------- */
// Swimming: only head and shoulders above the waterline, bobbing, with ripples and a wake.
function drawSwimmer(c, p, pl, t) {
  const bob = Math.round(Math.sin(t * 7)), wl = Math.round(p.y - 4 + bob); // waterline
  c.save(); c.beginPath(); c.rect(p.x - 12, wl - 30, 24, 30); c.clip();
  drawAvatar(c, p.x, p.y + 7 + bob, pl.dir, false, t, false);
  c.restore();
  const w = 9 + Math.floor(t * 4) % 3;
  rect(c, p.x - w, wl, w * 2, 1, '#e8f6ff'); rect(c, p.x - w - 2, wl + 1, 3, 1, '#bfe4fa'); rect(c, p.x + w - 1, wl + 1, 3, 1, '#bfe4fa');
  if (pl.moving) { // wake trailing behind
    const bx = -(pl.to.x - pl.from.x), by = -(pl.to.y - pl.from.y);
    for (let i = 1; i <= 3; i++) { const o = (i * 6 + Math.floor(t * 20) % 6); rect(c, p.x + bx * o - 2 + (i % 2) * 3, wl + 1 + by * o, 3, 1, '#d4eefc'); }
  }
}
// Wet for a while after a swim: drops falling off, fewer as he dries.
function drawDrips(c, p, wet, t) {
  const n = Math.ceil(wet / 4); // 4 drops fresh out of the sea, down to 1 at the end
  for (let i = 0; i < n; i++) {
    const ph = (t * 1.6 + i * .37) % 1, sx = [-6, 5, -3, 7][i], sy = [-18, -14, -9, -20][i];
    rect(c, Math.round(p.x + sx), Math.round(p.y + sy + ph * 14), 1, 2, '#7cc8ff');
  }
  if (Math.floor(t * 2) % 2) rect(c, p.x - 7, p.y, 3, 1, '#5aa9e0'); // little puddle shine
}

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
const HUTS = new Set(['quiz', 'pace', 'bin', 'sorta']);
// Entrances: a worn dirt path leading up to a welcome mat at each door. The mat lights up when you're close.
function drawEntrances(c, g, t, pl) {
  const glow = Math.floor(t * 3) % 2;
  PLACES.forEach(p => {
    if (p.id === 'edu') return; // the book stack is its own landmark
    const { rect:R, door:D } = p;
    const dy = Math.sign(D.y + .5 - (R.y + R.h / 2)), inside = D.y >= R.y && D.y < R.y + R.h; // path leads away from the building
    const cx = D.x * T + 8 + (p.entryX || 0);
    const first = D.y + (inside ? dy : 0) + (p.entryOff || 0) * dy;
    if (p.id === 'quest') { // an oval of trodden dirt across the finish line: one tile behind it, one in front
      // like the worn goalmouth on a football pitch: ragged edges, scuffed grass around it, a few surviving tufts
      const ox = cx, oy = (R.y + R.h) * T, rx = 8.5, ry = 15;
      for (let r = -ry; r < ry; r++) {
        const base = rx * Math.sqrt(1 - ((r + .5) / ry) ** 2), y = oy + r;
        const l = Math.round(base + (hh(r, 3) % 5) / 2 - 1), rr = Math.round(base + (hh(r, 7) % 5) / 2 - 1); // each side ragged on its own
        if (l + rr <= 0) continue;
        rect(c, ox - l, y, l + rr, 1, '#cfae72');
        for (let i = -l; i < rr; i++) {
          const n = hh(ox + i, y) % 23;
          if (n === 0) rect(c, ox + i, y, 1, 1, '#a8854e');           // dark grit
          else if (n === 1) rect(c, ox + i, y, 1, 1, '#e2c98f');      // pale dust
          else if (n === 2 && Math.abs(i) > 2) rect(c, ox + i, y, 1, 1, '#74b860'); // surviving tuft
        }
        // scuffed, thinning grass just outside the edge
        [[ox - l - 1, 5], [ox - l - 2, 11], [ox + rr, 5], [ox + rr + 1, 11]].forEach(([x, m], j) => {
          const n = hh(x, y + j) % m;
          if (n < 3) rect(c, x, y, 1, 1, n ? '#9dbb6a' : '#cfae72');
        });
      }
      [[-4, -9], [3, -2], [-2, 7]].forEach(([dx, dy2]) => rect(c, ox + dx, oy + dy2, 2, 1, '#a8854e')); // pebbles
      return;
    }
    // dirt path: short, widest at the mat; the huts each get their own length, width and wander so the row isn't uniform
    const hut = HUTS.has(p.id), seed = hh(D.x, D.y);
    const len = p.entryLen || (hut ? 1 + seed % 2 : 1), w0 = hut ? 8 + seed % 3 : 10, drift = hut ? (seed % 5) - 2 : 0;
    for (let k = 0, y = first; k < len && g[y] && 'gsd'.includes(g[y][D.x]); k++, y += dy) {
      const Y = y * T + (p.entryDY || 0);
      for (let r = 0; r < 16; r++) {
        const along = dy > 0 ? r : 15 - r, prog = (k * 16 + along) / (len * 16); // 0 at the mat → 1 at the far end
        const w = Math.max(4, Math.round(w0 - prog * 5)), x0 = Math.round(cx - w / 2 + drift * prog * 2) + (r % 5 ? 0 : (hh(D.x * 7 + r, y) % 3) - 1);
        rect(c, x0, Y + r, w, 1, '#d8b878'); rect(c, x0 - 1, Y + r, 1, 1, '#b8955a'); rect(c, x0 + w, Y + r, 1, 1, '#b8955a');
      }
      if (hh(y, D.x) % 2) rect(c, cx - 2 + (hh(y, D.x) % 4), Y + 4 + (hh(D.x, y) % 8), 2, 1, '#a8854e'); // pebble
    }
    // welcome mat right at the threshold
    if (p.id === 'quest') return; // the finish line gets a path but no mat
    const near = Math.abs(D.x - pl.tx) + Math.abs(D.y - pl.ty) <= 2;
    const my = first * T + (p.entryDY || 0) + (dy > 0 ? 1 : 10);
    box(c, cx - 6, my, 12, 5, near ? (glow ? '#ffd75e' : '#f5c84a') : '#b5523b');
    for (let i = 0; i < 12; i += 3) rect(c, cx - 6 + i, my + 2, 2, 1, near ? '#e9a93f' : '#8f3c2a');
  });
}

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
  for (let yy = Y - 4; yy < Y + 64; yy += 8) for (let xx = X + 5; xx < X + 28; xx += 6) rect(c, xx, yy, 4, 5, (hh(xx, yy) + Math.floor(t / 2)) % 5 === 0 ? '#ffe08a' : '#9fd0ea');
  box(c, X + 50, Y + 10, 28, 70, '#b5523b');
  for (let yy = Y + 16; yy < Y + 66; yy += 8) for (let xx = X + 53; xx < X + 76; xx += 6) rect(c, xx, yy, 4, 5, (hh(xx, yy) + Math.floor(t / 2)) % 4 === 0 ? '#ffe08a' : '#f2c9a5');
  box(c, X + 30, Y + 40, 20, 40, '#e8e2d0'); box(c, dx + 2, Y + 66, 12, 14, '#bde4f4');
  rect(c, X + 16, Y - 22, 1, 12, INK); rect(c, X + 15, Y - 24, 3, 2, Math.floor(t * 2) % 2 ? '#ff5a4f' : '#7a2a26');
  rect(c, X + 72, Y - 26, 2, 36, '#e9b93f'); rect(c, X + 56, Y - 26, 30, 2, '#e9b93f'); rect(c, X + 60 + Math.round(Math.sin(t) * 6), Y - 24, 1, 10, INK);
  // Passion project huts
  [['quiz', '#e9b93f', '#c99a2a', GL.q, '#5a3b00'], ['pace', '#ff8a4c', '#d96a30', GL.watch, '#5a1e00'], ['bin', '#5fbf7a', '#449a5d', GL.globe, '#0e3d22'], ['sorta', '#a07ad8', '#7f57bb', GL.chat, '#3a1d66']].forEach(([id, r1, r2, gl, gc]) => {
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
  // Languages — signpost with arrows pointing every which way
  R = P('langs').rect; X = R.x * T; Y = R.y * T;
  box(c, X + 7, Y - 18, 3, 30, '#8a5a32');
  [['#d8433a', -1], ['#2f7fe0', 1], ['#e9b93f', -1], ['#5fbf7a', 1]].forEach(([col, s], i) => {
    const bx = s > 0 ? X + 10 : X - 4, by = Y - 22 + i * 6;
    box(c, bx, by, 11, 4, col); rect(c, s > 0 ? bx + 11 : bx - 2, by + 1, 2, 2, col); rect(c, bx + 2, by + 1, 7, 1, '#ffffff99');
  });
  // Education — stack of books with a graduation cap
  R = P('edu').rect; X = R.x * T; Y = R.y * T;
  box(c, X - 2, Y + 8, 20, 5, '#2c5fa8'); box(c, X, Y + 2, 17, 5, '#d8433a'); box(c, X - 1, Y - 4, 18, 5, '#5fbf7a');
  rect(c, X + 1, Y + 10, 16, 1, '#f6f0e1'); rect(c, X + 2, Y + 4, 13, 1, '#f6f0e1'); rect(c, X + 1, Y - 2, 14, 1, '#f6f0e1');
  box(c, X + 4, Y - 9, 9, 4, INK); box(c, X - 1, Y - 12, 19, 3, INK);
  rect(c, X + 16, Y - 10, 1, 6 + Math.round(Math.sin(t * 2)), '#e9b93f'); rect(c, X + 15, Y - 4 + Math.round(Math.sin(t * 2)), 3, 2, '#e9b93f');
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

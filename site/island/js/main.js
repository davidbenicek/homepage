// Page shell: canvas scaling/camera, labels, dialogs, keyboard/touch input, quest HUD and the game loop.
import { SPR } from './sprite.js';
import { createWorld } from './world.js';
import { createQuest, loadScores, saveScore, qualifies, fmt } from './quest.js';
import { CONTENT } from './content.js';
import { music, sfx } from './audio.js';

const $ = s => document.querySelector(s);
const cv = $('#c'), ctx = cv.getContext('2d'), wrap = $('#wrap'), labelsEl = $('#labels');
const isTouch = matchMedia('(pointer:coarse)').matches;

/* ---------- input ---------- */
const KEYMAP = { ArrowLeft:'left', a:'left', A:'left', ArrowRight:'right', d:'right', D:'right', ArrowUp:'up', w:'up', W:'up', ArrowDown:'down', s:'down', S:'down' };
const held = new Set(); let lastKey = null;
const heldDir = () => { if (lastKey && held.has(lastKey)) return KEYMAP[lastKey]; for (const k of held) if (KEYMAP[k]) return KEYMAP[k]; return null; };

/* ---------- dialog ---------- */
let dlgOpen = false, onClose = null;
function openDialog({ title, text = '', items = [], html = '', stamp = null, actions = null, closed = null }) {
  dlgOpen = true; held.clear(); onClose = closed;
  $('#dlgT').textContent = title; $('#dlgP').textContent = text;
  $('#dlgL').innerHTML = items.map(([a, b, cls]) => `<li class="${cls || ''}">${a}<span>${b}</span></li>`).join('');
  $('#dlgExtra').innerHTML = html;
  $('#stamp').hidden = !stamp; $('#stamp').textContent = stamp || '';
  const acts = actions || [{ label:'▶ Back to the map (Esc)', fn:closeDialog }];
  const box = $('#dlgActions'); box.innerHTML = '';
  acts.forEach((a, i) => { const b = document.createElement('button'); b.textContent = a.label; b.className = i === 0 ? 'primary' : ''; b.onclick = a.fn; box.appendChild(b); });
  $('#dlg').hidden = false;
  ($('#dlgExtra input') || box.firstChild).focus();
}
function closeDialog() { if (!dlgOpen) return; dlgOpen = false; $('#dlg').hidden = true; held.clear(); cv.focus({ preventScroll:true }); const f = onClose; onClose = null; f && f(); }
$('#dlg').addEventListener('click', e => { if (e.target.id === 'dlg') closeDialog(); });

/* ---------- quest ---------- */
const hud = $('#hud'), countEl = $('#count');
const quest = createQuest({
  tick(ms, n) { $('#hudTime').textContent = fmt(ms); $('#hudGoal').textContent = n < 4 ? `coin ${n + 1}/4` : 'back to the arch!'; },
  countdown(label) { countEl.hidden = !label; countEl.textContent = label || ''; },
  state(s) {
    const on = s === 'countdown' || s === 'running';
    document.body.classList.toggle('questing', on); hud.hidden = !on;
    if (s === 'countdown') { $('#hudTime').textContent = fmt(0); $('#hudGoal').textContent = 'coin 1/4'; }
  },
  finish: showFinish,
});
const scoreItems = (hiIndex = -1) => {
  const s = loadScores();
  if (!s.length) return [['No times yet — be the first!', '']];
  return s.slice(0, 10).map((e, i) => [`${i + 1}. ${e.name}`, `${fmt(e.ms)} · ${e.date}`, i === hiIndex ? 'me' : '']);
};
function showQuestIntro() {
  sfx('open');
  openDialog({
    title:'Island Quest',
    text:`Collect the gold coins 1 → 4 in order, then race back to this arch. ${isTouch ? 'Steer with the on-screen pad' : 'Arrow keys (or WASD) only'} — no clicking!`,
    items:scoreItems(),
    actions:[{ label:'▶ Start the quest', fn:() => { closeDialog(); quest.start(performance.now()); } }, { label:'Maybe later', fn:closeDialog }],
  });
}
function showFinish(ms) {
  const good = qualifies(ms);
  openDialog({
    title:'Quest complete!',
    text:`Your time: ${fmt(ms)}.${good ? ' That makes the leaderboard — sign it:' : ''}`,
    items:scoreItems(),
    html:good ? '<form id="sign"><input id="initials" maxlength="3" placeholder="AAA" autocomplete="off" aria-label="Your initials"><button>Save</button></form>' : '',
    actions:[{ label:'↻ Play again', fn:() => { closeDialog(); quest.start(performance.now()); } }, { label:'Back to the map', fn:closeDialog }],
  });
  const form = $('#sign');
  if (form) form.onsubmit = e => {
    e.preventDefault();
    const idx = saveScore($('#initials').value.trim() || '???', ms);
    $('#dlgL').innerHTML = scoreItems(idx).map(([a, b, cls]) => `<li class="${cls}">${a}<span>${b}</span></li>`).join('');
    form.remove(); $('#dlgP').textContent = `Your time: ${fmt(ms)}. Saved!`; $('#dlgActions button').focus();
  };
}
$('#giveUp').onclick = () => quest.abort();

/* ---------- world ---------- */
function onDoor(place) {
  if (quest.active) return;
  if (place.id === 'quest') return showQuestIntro();
  const d = CONTENT[place.id]; if (!d) return;
  sfx('open');
  openDialog({ title:d.t, text:d.p, items:d.l, stamp:'COMING SOON' });
}
const world = createWorld({
  onDoor,
  blockClicks:() => quest.active,
  frozen:() => quest.state === 'countdown',
  arrive:(x, y) => quest.arrive(x, y),
  draw:(c, t) => quest.draw(c, t),
  speed:() => (quest.active ? 9 : 0),
});
quest.attach(world);
const [NW, NH] = world.size; cv.width = NW; cv.height = NH; ctx.imageSmoothingEnabled = false;

const nav = $('#nav');
world.places.forEach(p => {
  const b = document.createElement('button'); b.className = 'place'; b.innerHTML = p.label + (p.sub ? `<small>${p.sub}</small>` : '');
  b.addEventListener('click', e => { e.stopPropagation(); world.walkTo(p); }); p.el = b; labelsEl.appendChild(b);
  b.style.left = (p.lx / NW * 100) + '%'; b.style.top = (p.ly / NH * 100) + '%';
  const n = document.createElement('button'); n.textContent = p.label; n.addEventListener('click', () => world.walkTo(p)); nav.appendChild(n);
});

/* ---------- layout & camera ---------- */
let scale = 1, wrapW = 0, wrapH = 0, panX = 0;
function fit() {
  const vw = innerWidth, vh = innerHeight;
  // Wide screens: show the whole map. Narrow/portrait: zoom in and pan sideways with the avatar.
  scale = vw / vh < 1.1 ? Math.min(vh / NH, 2.2 * vw / NW) : Math.min(vw / NW, vh / NH);
  wrapW = NW * scale; wrapH = NH * scale; wrap.style.width = wrapW + 'px'; wrap.style.height = wrapH + 'px';
}
function placeWrap() {
  const vw = innerWidth, vh = innerHeight; let x;
  if (wrapW <= vw) x = (vw - wrapW) / 2;
  else { const f = world.focus(); const want = Math.max(vw - wrapW, Math.min(0, vw / 2 - f.x * scale)); panX += (want - panX) * .25; x = panX; }
  wrap.style.transform = `translate(${Math.round(x)}px,${Math.round((vh - wrapH) / 2)}px)`;
}
addEventListener('resize', fit); fit();

/* ---------- events ---------- */
const startMusic = () => music.start();
addEventListener('pointerdown', startMusic, { passive:true });
addEventListener('keydown', e => {
  startMusic();
  if (dlgOpen) { if (e.key === 'Escape') { e.preventDefault(); closeDialog(); } return; }
  if (e.key === 'Escape' && quest.active) { quest.abort(); return; }
  if (e.target.tagName === 'BUTTON' && (e.key === 'Enter' || e.key === ' ')) return;
  if (KEYMAP[e.key]) { e.preventDefault(); held.add(e.key); lastKey = e.key; }
  if ((e.key === 'Enter' || e.key === ' ') && !quest.active) { e.preventDefault(); world.enter(); }
});
addEventListener('keyup', e => held.delete(e.key));
addEventListener('blur', () => held.clear());
cv.addEventListener('click', e => { const r = cv.getBoundingClientRect(); world.click((e.clientX - r.left) / r.width * NW, (e.clientY - r.top) / r.height * NH); });

const musicBtn = $('#music');
const paintMusic = () => { musicBtn.textContent = music.enabled ? '♪ Music on' : '♪ Music off'; musicBtn.setAttribute('aria-pressed', music.enabled); };
musicBtn.onclick = e => { e.stopPropagation(); music.toggle(); paintMusic(); }; paintMusic();

// On-screen D-pad for touch devices during the quest.
document.querySelectorAll('#dpad button').forEach(b => {
  const k = b.dataset.key;
  const down = e => { e.preventDefault(); held.add(k); lastKey = k; }, up = () => held.delete(k);
  b.addEventListener('pointerdown', down); ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => b.addEventListener(ev, up));
});

/* ---------- loop ---------- */
let last = performance.now();
function loop(now) {
  const t = now / 1000, dt = Math.min(.05, (now - last) / 1000); last = now;
  quest.update(now);
  world.update(dt, heldDir, dlgOpen);
  ctx.clearRect(0, 0, NW, NH); world.draw(ctx, t);
  world.places.forEach(p => p.el.classList.toggle('near', world.isNear(p)));
  placeWrap();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// Exposed for debugging in the console.
window.__island = { world, quest, SPR };

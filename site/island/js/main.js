// Page shell: canvas scaling/camera, labels, dialogs, keyboard/touch input, quest HUD and the game loop.
import { SPR } from './sprite.js';
import { createWorld } from './world.js';
import { createQuest, loadScores, saveScore, qualifies, fmt } from './quest.js';
import { CONTENT, SAYINGS } from './content.js';
import { music, sounds, sfx, footstep, unlockAudio } from './audio.js';

const $ = s => document.querySelector(s);
const cv = $('#c'), ctx = cv.getContext('2d'), wrap = $('#wrap'), labelsEl = $('#labels');
const isTouch = matchMedia('(pointer:coarse)').matches;

/* ---------- input ---------- */
const KEYMAP = { ArrowLeft:'left', a:'left', A:'left', ArrowRight:'right', d:'right', D:'right', ArrowUp:'up', w:'up', W:'up', ArrowDown:'down', s:'down', S:'down' };
const held = new Set(); let lastKey = null;
const heldDir = () => { if (lastKey && held.has(lastKey)) return KEYMAP[lastKey]; for (const k of held) if (KEYMAP[k]) return KEYMAP[k]; return null; };

/* ---------- dialog ---------- */
let dlgOpen = false, onClose = null;
function openDialog({ title, text = '', items = [], html = '', stamp = null, actions = null, closed = null, wide = false }) {
  dlgOpen = true; held.clear(); onClose = closed;
  $('#dlgT').textContent = title; $('#dlgP').textContent = text;
  $('#dlgL').innerHTML = items.map(([a, b, cls]) => `<li class="${cls || ''}">${a}<span>${b}</span></li>`).join('');
  $('#dlgExtra').innerHTML = html;
  $('#stamp').hidden = !stamp; $('#stamp').textContent = stamp || '';
  const acts = actions || [{ label:'▶ Back to the map (Esc)', fn:closeDialog }];
  const box = $('#dlgActions'); box.innerHTML = '';
  acts.forEach((a, i) => { const b = document.createElement('button'); b.textContent = a.label; b.className = i === 0 ? 'primary' : ''; b.onclick = a.fn; box.appendChild(b); });
  $('#dlg .box').classList.toggle('wide', wide); $('#dlg .box').scrollTop = 0; $('#dlg').hidden = false;
  ($("#dlgExtra input") || box.firstChild).focus({ preventScroll:true });
}
function closeDialog() { if (!dlgOpen) return; dlgOpen = false; $('#dlg').hidden = true; held.clear(); cv.focus({ preventScroll:true }); const f = onClose; onClose = null; f && f(); }
$('#dlg').addEventListener('click', e => { if (e.target.id === 'dlg') closeDialog(); });

/* ---------- quest ---------- */
const hud = $('#hud'), countEl = $('#count');
const quest = createQuest({
  tick(ms, n) { $('#hudTime').textContent = fmt(ms); $('#hudGoal').textContent = goalText(n); },
  countdown(label) { countEl.hidden = !label; countEl.textContent = label || ''; },
  state(s) {
    const on = s === 'countdown' || s === 'running';
    if (s === 'countdown') music.start(); else if (!on) music.stop(); // soundtrack only plays during the quest
    document.body.classList.toggle('questing', on); hud.hidden = !on;
    if (s === 'countdown') { $('#hudTime').textContent = fmt(0); $('#hudGoal').textContent = goalText(0); }
  },
  finish: showFinish,
});
const ISLANDS = ['CV island', 'Work island', 'Projects island', 'Blog island'];
const goalText = n => (n < 4 ? `Next: coin ${n + 1} · ${ISLANDS[n]}` : '★ All coins! Run back to the arch');
const keysHint = isTouch ? 'Steer with the ◀ ▲ ▶ ▼ pad' : 'Use the arrow keys (or WASD)';
const LB_HEAD = '<h3>Best times on this device</h3>';
const scoreItems = (hiIndex = -1) => {
  const s = loadScores();
  if (!s.length) return [['No times yet — be the first!', '']];
  return s.slice(0, 10).map((e, i) => [`${i + 1}. ${e.name}`, `${fmt(e.ms)} · ${e.date}`, i === hiIndex ? 'me' : '']);
};
function showQuestIntro() {
  sfx('open');
  openDialog({
    title:'Island Quest',
    text:'Race around the islands against the clock.',
    html:`<ol class="steps">
      <li>Press <b>Start</b> — a 3‑2‑1 countdown begins and the clock starts on GO.</li>
      <li>Grab the gold coins <b>in order: 1 → 2 → 3 → 4</b>. The glowing one with the arrow above it is next.</li>
      <li>Then run <b>back to this arch</b> to stop the clock.</li>
      <li>${keysHint} — clicking is switched off during the quest. <b>Esc</b> or “Give up” quits.</li>
    </ol>${LB_HEAD}`,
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
    html:(good ? '<form id="sign"><input id="initials" maxlength="3" placeholder="AAA" autocomplete="off" aria-label="Your initials"><button>Save</button></form>' : '') + LB_HEAD,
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
  const actions = d.goto ? [
    { label:d.goto.label, fn:() => { closeDialog(); world.walkTo(byId(d.goto.id)); } },
    { label:'Back to the map (Esc)', fn:closeDialog },
  ] : null;
  openDialog({ title:d.t, text:d.p, items:d.l || [], html:d.html || '', stamp:d.soon ? 'Coming soon' : null, wide:!!d.html, actions });
}
/* ---------- speech bubble ---------- */
const bubble = $('#bubble'); let bubbleUntil = 0, deck = [];
const placeBubble = () => { const f = world.focus(); bubble.style.left = (f.x / NW * 100) + '%'; bubble.style.top = ((f.y - 27) / NH * 100) + '%'; };
function say() {
  if (!deck.length) deck = [...SAYINGS].sort(() => Math.random() - .5); // go through every line before repeating
  const line = deck.pop();
  bubble.textContent = line; placeBubble(); bubble.hidden = false; bubbleUntil = performance.now() + 1800 + line.length * 55;
  sfx('talk');
}
const world = createWorld({
  onDoor,
  onAvatar:say,
  blockClicks:() => quest.active,
  frozen:() => quest.state === 'countdown',
  arrive:(x, y) => quest.arrive(x, y),
  draw:(c, t) => quest.draw(c, t),
  speed:() => (quest.active ? 9 : 0),
  step:kind => footstep(kind),
});
quest.attach(world);
const [NW, NH] = world.size; cv.width = NW; cv.height = NH; ctx.imageSmoothingEnabled = false;

const nav = $('#nav');
world.places.forEach(p => {
  const b = document.createElement('button'); b.className = 'place'; b.innerHTML = p.label + (p.sub ? `<small>${p.sub}</small>` : '') + (p.soon ? '<span class="tag">Coming soon</span>' : '');
  b.addEventListener('click', e => { e.stopPropagation(); world.walkTo(p); }); p.el = b; labelsEl.appendChild(b);
  b.style.left = (p.lx / NW * 100) + '%'; b.style.top = (p.ly / NH * 100) + '%';
});

// Mobile nav: the three projects live in a "Side projects" popup so the bar fits on small screens.
const navMenu = $('#navMenu'), byId = id => world.places.find(p => p.id === id);
const closeMenu = () => { navMenu.hidden = true; spBtn.setAttribute('aria-expanded', 'false'); };
const navBtn = (label, fn, parent = nav) => { const b = document.createElement('button'); b.textContent = label; b.addEventListener('click', fn); parent.appendChild(b); return b; };
const go = id => () => { closeMenu(); world.walkTo(byId(id)); };
navBtn('CV', go('cv')); navBtn('Work', go('work'));
const spBtn = navBtn('Side projects ▴', e => { e.stopPropagation(); if (navMenu.hidden) { navMenu.hidden = false; spBtn.setAttribute('aria-expanded', 'true'); navMenu.querySelector('button').focus(); } else closeMenu(); });
spBtn.setAttribute('aria-haspopup', 'true'); spBtn.setAttribute('aria-expanded', 'false');
['quiz', 'pace', 'bin', 'sorta'].forEach(id => navBtn(byId(id).label, go(id), navMenu));
navBtn('Blog', go('blog')); navBtn('Quest ★', go('quest'));
addEventListener('pointerdown', e => { if (!navMenu.hidden && !navMenu.contains(e.target) && e.target !== spBtn) closeMenu(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && !navMenu.hidden) { closeMenu(); spBtn.focus(); } });

/* ---------- layout & camera ---------- */
let scale = 1, wrapW = 0, wrapH = 0, panX = 0;
// Breathing room: keep the top labels off the page edge, and the map clear of the mobile bottom nav.
const mobileUI = matchMedia('(max-width:760px), (pointer:coarse) and (max-height:500px)');
const pads = () => ({ top:mobileUI.matches ? 28 : 44, bottom:mobileUI.matches ? 64 : 12 });
function fit() {
  const vw = innerWidth, { top, bottom } = pads(), vh = innerHeight - top - bottom;
  // Wide screens: show the whole map. Narrow/portrait: zoom in and pan sideways with the avatar.
  scale = vw / vh < 1.1 ? Math.min(vh / NH, 2.2 * vw / NW) : Math.min(vw / NW, vh / NH);
  wrapW = NW * scale; wrapH = NH * scale; wrap.style.width = wrapW + 'px'; wrap.style.height = wrapH + 'px';
}
function placeWrap() {
  const vw = innerWidth, { top, bottom } = pads(), vh = innerHeight - top - bottom; let x;
  if (wrapW <= vw) x = (vw - wrapW) / 2;
  else { const f = world.focus(); const want = Math.max(vw - wrapW, Math.min(0, vw / 2 - f.x * scale)); panX += (want - panX) * .25; x = panX; }
  wrap.style.transform = `translate(${Math.round(x)}px,${Math.round(top + (vh - wrapH) / 2)}px)`;
}
addEventListener('resize', fit); fit();

/* ---------- events ---------- */
addEventListener('pointerdown', unlockAudio, { passive:true });
addEventListener('keydown', unlockAudio);
addEventListener('keydown', e => {
  if (dlgOpen) { if (e.key === 'Escape') { e.preventDefault(); closeDialog(); } return; }
  if (e.key === 'Escape' && quest.active) { quest.abort(); return; }
  if (e.target.tagName === 'BUTTON' && (e.key === 'Enter' || e.key === ' ')) return;
  if (KEYMAP[e.key]) { e.preventDefault(); held.add(e.key); lastKey = e.key; }
  if ((e.key === 'Enter' || e.key === ' ') && !quest.active) { e.preventDefault(); world.enter(); }
});
addEventListener('keyup', e => held.delete(e.key));
addEventListener('blur', () => held.clear());
cv.addEventListener('click', e => { const r = cv.getBoundingClientRect(); world.click((e.clientX - r.left) / r.width * NW, (e.clientY - r.top) / r.height * NH); });

const musicBtn = $('#music'), soundBtn = $('#sounds');
const paintAudio = () => {
  musicBtn.textContent = music.enabled ? '♪ Music on' : '♪ Music off'; musicBtn.setAttribute('aria-pressed', music.enabled);
  soundBtn.textContent = sounds.enabled ? '🔊 Sounds on' : '🔈 Sounds off'; soundBtn.setAttribute('aria-pressed', sounds.enabled);
};
musicBtn.onclick = e => { e.stopPropagation(); if (music.toggle() && quest.active) music.start(); paintAudio(); };
soundBtn.onclick = e => { e.stopPropagation(); if (sounds.toggle()) sfx('open'); paintAudio(); };
paintAudio();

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
  if (!bubble.hidden) {
    if (now > bubbleUntil || quest.active) bubble.hidden = true;
    else placeBubble();
  }
  placeWrap();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// Exposed for debugging in the console.
window.__island = { world, quest, SPR };

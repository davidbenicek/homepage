// Pixel avatar: 16px wide sprite drawn from character maps (see PAL for the key).
export const INK = '#1b1b26';
const PAL = { k:INK, H:'#2e2019', h:'#4d3828', S:'#e3a982', s:'#c98a64', b:'#c4957a', E:'#2f7fe0', e:'#ffffff',
              G:'#73a085', g:'#587f68', w:'#eef0e2', J:'#3b3f4a', j:'#2c2f37', F:'#202020' };
const FRONT = [
  '....kk.kk.kk....', '...kHHkHHkHHk...', '..kHHhHHHhHHHk..', '..kHHHHHHHHHHk..', '..kHHSHHSHHSHk..', '..kHSSSSSSSSHk..',
  '.kSSSHHSSHHSSSk.', '.kSSSeESSEeSSSk.', '..kSSSSssSSSSk..', '..kbSSSSSSSSbk..', '...kbbSkkSbbk...', '....kbbbbbbk....',
  '....kGGssGGk....', '..kGGGGGGGGGGk..', '.kGGGGwwwwGGGGk.', '.kGgGGGGGGGGgGk.', '.kGgGGGGGGGGgGk.', '.kSkGGGGGGGGkSk.',
  '...kJJJJJJJJk...', '...kJJJjjJJJk...', '...kJJJkkJJJk...', '...kJJJkkJJJk...', '...kFFFkkFFFk...', '....kkk..kkk....'];
const BACK = [
  '....kk.kk.kk....', '...kHHkHHkHHk...', '..kHHhHHHhHHHk..', '..kHHHHHHHHHHk..', '..kHHHHhHHHHHk..', '..kHHHHHHHHHHk..',
  '.kSHHHHHHHHHHSk.', '.kSHHHHHHHHHHSk.', '..kHHHHHHHHHHk..', '..kHHHHHHHHHHk..', '...kSSSSSSSSk...', '....kSSSSSSk....',
  '....kGGGGGGk....', '..kGGGGGGGGGGk..', '.kGGGGGGGGGGGGk.', '.kGgGGGGGGGGgGk.', '.kGgGGGGGGGGgGk.', '.kSkGGGGGGGGkSk.',
  '...kJJJJJJJJk...', '...kJJJjjJJJk...', '...kJJJkkJJJk...', '...kJJJkkJJJk...', '...kFFFkkFFFk...', '....kkk..kkk....'];
const SIDE = [
  '.....kk.kk......', '....kHHkHHk.....', '...kHHhHHHHk....', '...kHHHHHHHHk...', '...kHHHHHHSHk...', '...kHHHSSSSSk...',
  '...kHHsSSHHSk...', '...kHSsSSSESk...', '...kHSSSSSSSSk..', '...kbSSSSSSSk...', '....kbbbbSkk....', '.....kbbbbk.....',
  '.....kGssGk.....', '....kGGGGGGk....', '....kGGGGGwk....', '....kGgGGGGk....', '....kGgGGGGk....', '....kGSGGGGk....',
  '....kJJJJJJk....', '....kJJJJJJk....', '....kJJkJJJk....', '....kJJkJJJk....', '....kFFkFFFFk...', '.....kk.kkkk....'];
const LEG_F1 = ['...kJJJkkJJJk...','...kFFFkkJJJk...','....kkk.kFFFk...','.........kkk....'];
const LEG_F2 = ['...kJJJkkJJJk...','...kJJJkkFFFk...','...kFFFk.kkk....','....kkk.........'];
const LEG_S  = ['...kJJk.kJJk....','..kJJk...kJJk...','..kFFFk..kFFFFk.','...kkk....kkkk..'];
const legs = (b, l) => b.slice(0, b.length - 4).concat(l);
function bake(rows, flip) {
  const c = document.createElement('canvas'); c.width = 16; c.height = rows.length;
  const x = c.getContext('2d');
  rows.forEach((r, j) => { r = r.padEnd(16, '.').slice(0, 16);
    for (let i = 0; i < 16; i++) { const ch = r[i]; if (ch === '.') continue; x.fillStyle = PAL[ch] || '#f0f'; x.fillRect(flip ? 15 - i : i, j, 1, 1); } });
  return c;
}
export const SPR = {
  down:  [bake(FRONT), bake(legs(FRONT, LEG_F1)), bake(FRONT), bake(legs(FRONT, LEG_F2))],
  up:    [bake(BACK),  bake(legs(BACK, LEG_F1)),  bake(BACK),  bake(legs(BACK, LEG_F2))],
  right: [bake(SIDE),  bake(legs(SIDE, LEG_S)),   bake(SIDE),  bake(legs(SIDE, LEG_S))],
  left:  [bake(SIDE,1),bake(legs(SIDE, LEG_S),1), bake(SIDE,1),bake(legs(SIDE, LEG_S),1)],
};
export function drawAvatar(c, x, y, dir, moving, t, running) {
  const f = moving ? Math.floor(t * (running ? 18 : 9)) % 4 : 0;
  const img = SPR[dir][f];
  c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(Math.round(x - 6), Math.round(y - 2), 12, 3);
  c.drawImage(img, Math.round(x - 8), Math.round(y - img.height - (f % 2 ? 1 : 0)));
}

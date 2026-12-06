// Pixel-art drawing helpers. Everything is drawn at native resolution (16px tiles) and scaled up with CSS.
import { INK } from './sprite.js';
export const hh = (x, y) => { let n = (x * 374761393 + y * 668265263) | 0; n = (n ^ (n >>> 13)) * 1274126177; return (n ^ (n >>> 16)) >>> 0; };
export function box(c, x, y, w, h, col) { c.fillStyle = INK; c.fillRect(x - 1, y - 1, w + 2, h + 2); c.fillStyle = col; c.fillRect(x, y, w, h); }
export function rect(c, x, y, w, h, col) { c.fillStyle = col; c.fillRect(x, y, w, h); }
export function glyph(c, rows, x, y, col, s = 1) { c.fillStyle = col; rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === '#') c.fillRect(x + i * s, y + j * s, s, s); }); }
export const GL = {
  q:['.###.','#...#','....#','..##.','..#..','.....','..#..'],
  plus:['.....','..#..','..#..','#####','..#..','..#..','.....'],
  watch:['..#..','.###.','#...#','#.#.#','#..##','#...#','.###.'],
  globe:['.###.','#.#.#','#####','#.#.#','#####','#.#.#','.###.'],
  chat:['#####','#...#','#.#.#','#...#','#####','.#...','#....'],
  C:['.###.','#...#','#....','#....','#....','#...#','.###.'],
  V:['#...#','#...#','#...#','#...#','.#.#.','.#.#.','..#..'],
  cup:['......','#####.','#...##','#...#.','#...##','.###..','......'],
  pen:['....#','...##','..##.','.##..','##...','#....','.....'],
  arrow:['.....','..#..','...#.','#####','...#.','..#..','.....'],
};
export function gable(c, x, y, w, h, col, dark) {
  for (let i = 0; i < h; i++) {
    const inset = Math.floor((h - 1 - i) * (w / 2 - 5) / Math.max(1, h - 1));
    rect(c, x + inset - 1, y + i, w - 2 * inset + 2, 1, INK);
    rect(c, x + inset, y + i, w - 2 * inset, 1, (Math.floor(i / 3) % 2) ? dark : col);
  }
  const top = Math.floor((h - 1) * (w / 2 - 5) / Math.max(1, h - 1));
  rect(c, x + top, y - 1, w - 2 * top, 1, INK);
  rect(c, x - 2, y + h, w + 4, 2, INK);
}
export function windowPane(c, x, y, w, h, glass = '#bfe3f2') { box(c, x, y, w, h, glass); rect(c, x + Math.floor(w / 2), y, 1, h, INK); rect(c, x, y + Math.floor(h / 2), w, 1, INK); rect(c, x + 1, y + 1, 2, 2, '#fff'); }
export function door(c, x, y, col = '#7a4a2a') { box(c, x, y, 8, 12, col); rect(c, x + 6, y + 6, 1, 1, '#e9b93f'); }
export function smoke(c, x, y, t) { for (let i = 0; i < 3; i++) { const p = (t * 0.5 + i / 3) % 1; c.globalAlpha = 1 - p; rect(c, Math.round(x + Math.sin((p + i) * 6) * 2), Math.round(y - p * 26), 4 - Math.floor(p * 2), 4 - Math.floor(p * 2), '#d9d6e0'); } c.globalAlpha = 1; }
export function palm(c, x, y, t) {
  const sw = Math.round(Math.sin(t * 1.5 + x) * 1);
  rect(c, x + 7, y - 2, 3, 16, INK); rect(c, x + 8, y - 2, 1, 16, '#9a6a3e');
  [[-7, 0], [3, 0], [-5, -3], [1, -3]].forEach(([dx, dy]) => { rect(c, x + 8 + dx + sw, y - 4 + dy, 7, 3, INK); rect(c, x + 9 + dx + sw, y - 3 + dy, 5, 1, '#3f9a4f'); });
  rect(c, x + 7, y - 2, 2, 2, '#7a4a2a');
}
export function grassTile(c, x, y, base = '#67ad5b') { const X = x * 16, Y = y * 16, h = hh(x, y); rect(c, X, Y, 16, 16, base);
  if (h % 4 === 0) { rect(c, X + 4 + h % 7, Y + 6 + (h >> 3) % 6, 1, 2, '#4f8f48'); rect(c, X + 5 + h % 7, Y + 5 + (h >> 3) % 6, 1, 3, '#4f8f48'); }
  if (h % 9 === 1) rect(c, X + (h >> 4) % 13, Y + (h >> 8) % 13, 2, 1, '#86c46e'); }
export function waterTile(c, g, x, y, t, base = '#3d8fd0') { const X = x * 16, Y = y * 16; rect(c, X, Y, 16, 16, base);
  const ph = Math.floor(t * 2 + hh(x, y) % 4); if ((x * 3 + y + ph) % 5 === 0) rect(c, X + 3 + (hh(x, y) % 6), Y + 6 + (ph % 2) * 4, 5, 1, '#8fd0f0');
  const land = (i, j) => g[j] && g[j][i] && !'wr'.includes(g[j][i]);
  if (land(x, y - 1)) { rect(c, X, Y, 16, 2, '#9fdcf5'); if ((ph + x) % 2) rect(c, X + 2, Y + 2, 6, 1, '#cdeffa'); } }

export const DIGITS = {
  1:['.#.','##.','.#.','.#.','###'], 2:['##.','..#','.#.','#..','###'],
  3:['##.','..#','.#.','..#','##.'], 4:['#.#','#.#','###','..#','..#'],
};
export function flag(c, x, y, t) {
  rect(c, x, y, 1, 14, INK);
  const w = Math.floor(t * 4) % 2;
  for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) rect(c, x + 1 + i, y + j + (i > 3 ? w : 0), 1, 1, (i + j) % 2 ? '#f6f0e1' : INK);
}

// Original condensed lettering, insignia and the link preview share a single palette.
import { createCanvas, loadImage, Path2D } from '@napi-rs/canvas';
import { readFileSync, writeFileSync } from 'node:fs';

const output = (file, data) => writeFileSync('public/' + file, data);
// Keep the full-resolution source PNGs outside the static deployment.
for (const setting of ['countryside', 'city', 'laboratory']) {
  const art = await loadImage('art/' + setting + '-command-art.png');
  const poster = createCanvas(art.width, art.height);
  poster.getContext('2d').drawImage(art, 0, 0);
  output('game-assets/' + setting + '-command-art.webp', poster.toBuffer('image/webp', 84));
}
const orange = '#ff6029';
const letters = {
  M: [72, 'M0 0H27L36 54 45 0H72V100H53L54 39 43 100H29L18 39 19 100H0Z'],
  E: [48, 'M0 0H48V19H21V39H44V58H21V81H48V100H0Z'],
  X: [58, 'M0 0H22L29 31 36 0H58L43 49 58 100H36L29 68 22 100H0L15 49Z'],
  T: [52, 'M0 0H52V19H37V100H15V19H0Z'],
  R: [55, 'M0 0H44L54 10V45L46 53 54 61V100H33V66L30 63H21V100H0ZM21 18V45H30L33 42V21L30 18Z'],
  A: [61, 'M13 0H48L61 100H39L37 80H23L21 100H0ZM30 17L25 62H35Z'],
  C: [54, 'M10 0H44L54 10V39H33V21L30 18H24L21 21V79L24 82H30L33 79V61H54V90L44 100H10L0 90V10Z'],
  I: [22, 'M0 0H22V100H0Z'],
  O: [56, 'M10 0H46L56 10V90L46 100H10L0 90V10ZM21 21V79L24 82H32L35 79V21L32 18H24Z'],
  N: [58, 'M0 0H22L39 54 37 0H58V100H36L19 46 21 100H0Z'],
  P: [54, 'M0 0H44L54 10V55L44 65H21V100H0ZM21 18V47H30L33 44V21L30 18Z'],
  L: [46, 'M0 0H21V81H46V100H0Z'],
};
const title = createCanvas(2240, 840);
const ink = title.getContext('2d');
ink.scale(4, 4);
function line(word, color, width, top) {
  ink.save();
  const size = [...word].reduce((total, id) => total + letters[id][0] + 5, -5);
  ink.translate(0, top);
  ink.scale(width / size, 1);
  ink.fillStyle = color;
  for (const id of word) {
    ink.fill(new Path2D(letters[id][1]), 'evenodd');
    ink.translate(letters[id][0] + 5, 0);
  }
  ink.restore();
}
line('EXTERMINATION', '#f4f1e6', 560, 0);
line('PROTOCOL', orange, 466, 110);
ink.fillStyle = orange;
for (let i = 0; i < 3; ++i) {
  const x = 471 + i * 24;
  ink.fill(new Path2D(`M${x} 210l24 -100h17l-24 100Z`));
}
// Eroded ink, repeatable for regenerating the same title and card.
let state = 4231;
function random() {
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
  return state / 4294967296;
}
ink.globalCompositeOperation = 'destination-out';
for (let i = 0; i < 34000; ++i) {
  const x = random() * 560,
    y = random() * 210;
  ink.globalAlpha = random() ** 2 * 0.86;
  const r = random() ** 3 * 1.1 + 0.13;
  ink.fillRect(x, y, r * (random() < 0.006 ? 13 : 1), r * 0.7);
  if (i % 35 === 0) {
    for (let j = 0; j < 18; j++) {
      ink.fillRect(x + random() * 6, y + random() * 3, random() * 1.4, random() + 0.2);
    }
  }
}
output('game-assets/title.webp', title.toBuffer('image/webp', 96));

const mark = readFileSync('public/insignia.svg', 'utf8').split('<path d="')[1].split('"')[0];
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128"><rect width="128" height="128" rx="22" fill="#09181b"/><path transform="translate(14 15)" fill="${orange}" d="${mark}"/></svg>\n`;
output('favicon.svg', icon);
for (const size of [16, 32, 180, 192, 512]) {
  const img = createCanvas(size, size);
  const c = img.getContext('2d');
  c.scale(size / 128, size / 128);
  c.fillStyle = '#09181b';
  c.fillRect(0, 0, 128, 128);
  c.translate(14, 15);
  c.fillStyle = orange;
  c.fill(new Path2D(mark));
  const name = size < 100 ? 'favicon-' + size : size === 180 ? 'apple-touch-icon' : 'icon-' + size;
  output(name + '.png', img.toBuffer('image/png'));
}

const card = createCanvas(1200, 630);
const ctx = card.getContext('2d');
const painting = await loadImage('public/game-assets/dead-harvest.webp');
ctx.drawImage(painting, 0, 0, 1200, (1200 * painting.height) / painting.width);
const shade = ctx.createLinearGradient(0, 0, 700, 0);
shade.addColorStop(0, 'rgba(2,14,16,.34)');
shade.addColorStop(0.57, 'rgba(2,14,16,.68)');
shade.addColorStop(1, 'rgba(2,14,16,0)');
ctx.fillStyle = shade;
ctx.fillRect(0, 0, 700, 630);
ctx.drawImage(title, 64, 217, 532, 199.5);
output('share-card.jpg', card.toBuffer('image/jpeg', 94));

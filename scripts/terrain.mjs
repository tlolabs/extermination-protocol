// Bake weathering and soft contact shadows once. The physics map and all
// three surfaces use the same metre grid, including the extraction circle.
import { createCanvas } from '@napi-rs/canvas';
import { mkdirSync, writeFileSync } from 'node:fs';
import map from '../godot/arena.json' with { type: 'json' };

const pixels = 2048;
const half = map.floorSize / 2;
mkdirSync('godot/ground', { recursive: true });
for (const theme of ['nests', 'rescues', 'reactors']) {
  const canvas = createCanvas(pixels, pixels);
  const c = canvas.getContext('2d');
  const farm = theme === 'nests',
    lab = theme === 'reactors';
  let seed = 52;
  const rand = () => (seed = Math.imul(seed, 48271) >>> 0) / 4294967296;
  const pos = () => (rand() * 2 - 1) * half;
  const pick = (a) => a[Math.floor(rand() * a.length)];
  c.translate(pixels / 2, pixels / 2);
  c.scale(pixels / map.floorSize, pixels / map.floorSize);
  function rect(x, z, w, d, color) {
    c.fillStyle = color;
    c.fillRect(x, z, w, d);
  }
  function line(x, z, x2, z2, color, width) {
    c.beginPath();
    c.moveTo(x, z);
    c.lineTo(x2, z2);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  function spot(x, z, radius, color) {
    const grad = c.createRadialGradient(x, z, 0, x, z, radius);
    grad.addColorStop(0, color);
    grad.addColorStop(1, color.slice(0, 7) + '00');
    rect(x - radius, z - radius, radius * 2, radius * 2, grad);
  }
  function patch(x, z, w, d, color) {
    c.beginPath();
    for (let k = 0; k < 16; k++) {
      const a = (k * Math.PI) / 8;
      c.lineTo(x + Math.cos(a) * w * (0.6 + rand() * 0.4), z + Math.sin(a) * d * (0.6 + rand() * 0.4));
    }
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }
  rect(-half, -half, 2 * half, 2 * half, farm ? '#464e39' : lab ? '#324956' : '#45535b');
  if (farm) {
    for (let i = 0; i < 9000; ++i) {
      patch(
        pos(),
        pos(),
        2.3 * rand(),
        1.7 * rand(),
        pick(['#b8854627', '#9d9e5530', '#062f3e33', '#0c23202f']),
      );
    }
    for (let i = 0; i < 33000; i++) {
      const x = pos(),
        y = pos();
      for (let j = 0; j < 4; j++) {
        rect(
          x + rand() * 0.4,
          y + rand() * 0.4,
          0.08 + rand() * 0.16,
          0.08,
          pick(['#15262366', '#c4b97050', '#6b844b77']),
        );
      }
    }
  } else {
    const step = lab ? 2 : 3;
    for (let z = -half; z < half; z += step)
      for (let x = -half; x < half; x += step) {
        rect(x, z, step, step, '#192b32');
        rect(
          x + 0.045,
          z + 0.045,
          step - 0.07,
          step - 0.07,
          pick(lab ? ['#405767', '#364d5b', '#354f60'] : ['#4c575e', '#505c63', '#455159']),
        );
        rect(x + 0.04, z + 0.04, step - 0.09, 0.045, '#8babb067');
        if (!lab) continue;
        for (const u of [0.13, 1.87])
          for (const v of [0.13, 1.87]) rect(x + u, z + v, 0.06, 0.06, '#13252e');
        if (rand() > 0.85) {
          for (let j = 0; j < 8; j++) rect(x + 0.4 + j * 0.15, z + 0.6, 0.08, 0.8, '#11263490');
        }
      }
  }
  for (let i = 0; i < 2; i++) {
    c.save();
    c.rotate((i * Math.PI) / 2);
    if (farm) {
      for (let k = 0; k < 1700; k++)
        patch(
          pos(),
          (rand() - 0.5) * 7,
          rand() * 2,
          rand(),
          pick(['#695f4aaa', '#94826051', '#343b37aa']),
        );
    }
    rect(-half, -3.08, half * 2, 6.16, farm ? '#535453' : lab ? '#243d49' : '#303f4a');
    for (const side of [1, -1]) {
      rect(-half, side * 2.84, 2 * half, 0.09, lab ? '#58e7dbb0' : '#f3ede283');
      if (!farm) {
        rect(-half, side * 3.12, 2 * half, 0.1, '#112632');
        rect(-half, side * 3.28, 2 * half, 0.09, lab ? '#91f4eb' : '#8e9998');
      }
      for (let k = 0; k < 800; k++) {
        rect(pos(), side * (1.4 + (rand() - 0.5) * 2.22), rand() * 5, rand() * 0.1, '#071d2524');
      }
    }
    c.restore();
  }
  for (let i = 0; i < 2; i++) {
    c.save();
    c.rotate((i * Math.PI) / 2);
    for (const side of [1, -1]) {
      c.save();
      c.scale(side, 1);
      for (let x = 4; x < half; x += 3) {
        rect(x, -0.19, 2.05, 0.11, '#efb65bb0');
        rect(x, 0.08, 2.05, 0.11, '#efb65bb0');
      }
      if (!farm) {
        for (let j = 0; j < 8; j++) {
          rect(4.2, -2.75 + j * 0.7, 1.06, 0.35, lab ? '#e8bb5fa0' : '#eff4e47f');
        }
      }
      for (let j = 0; j < 12; j++) {
        const x = rand() * 26,
          z = (rand() - 0.5) * 4.5;
        patch(x, z, rand() * 1.7, rand() * 0.7, '#0a202955');
        rect(x - 0.3, z - 0.14, rand() * 0.7, 0.04, '#84b2ad69');
      }
      c.restore();
    }
    c.restore();
  }
  // Landing zone, worn lane paint, debris and cracks
  for (const [r, width, color] of [
    [2.88, 0.1, '#f6edd294'],
    [3.06, 0.055, '#fbcb72a1'],
  ]) {
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  for (let i = 0; i < 4; i++) {
    rect(-0.52, 2.8, 1.04, 0.29, '#f3ce87b0');
    c.rotate(Math.PI / 2);
  }
  rect(-1, -1.4, 0.45, 2.8, '#f1eddd66');
  rect(0.55, -1.4, 0.45, 2.8, '#f1eddd66');
  rect(-0.55, -0.25, 1.1, 0.5, '#f1eddd66');
  for (let k = 0; k < (lab ? 100 : 620); k++) {
    let x = pos(),
      y = pos();
    const a = rand() * Math.PI * 2;
    for (let j = 0; j < 7; j++) {
      const t = a + rand() * 1.9,
        u = x + Math.cos(t) * rand() * 0.48,
        v = y + Math.sin(t) * rand() * 0.48;
      line(x, y, u, v, '#0c171d77', 0.04);
      x = u;
      y = v;
    }
  }
  for (let i = 0; i < (lab ? 8000 : 58000); i++) {
    const s = 0.04 + rand() ** 4 * 0.28;
    rect(pos(), pos(), s, s * 0.62, pick(['#101c2680', '#151f2138', '#dfd7be46']));
  }
  // Ambient shadowing for the static geometry, including a long, cool cast shadow.
  for (const [, x, z, w, d] of map.blocks.concat(map.layouts[theme])) {
    for (let j = 1; j < 12; j++) {
      const spread = j * 0.1;
      rect(x - w / 2 - spread, z - d / 2 - spread, w + 2 * spread, d + 2 * spread, '#03161b14');
    }
    const dx = -Math.min(w * 0.6, 2.4),
      dz = Math.min(d * 0.6, 2);
    c.beginPath();
    c.moveTo(x - w / 2, z - d / 2);
    c.lineTo(x + w / 2, z + d / 2);
    c.lineTo(x + dx + w / 2, z + dz + d / 2);
    c.lineTo(x + dx - w / 2, z + dz + d / 2);
    c.lineTo(x + dx - w / 2, z + dz - d / 2);
    c.closePath();
    c.fillStyle = '#06121a68';
    c.fill();
  }
  for (let i = 0; i < 520; i++) spot(pos(), pos(), rand() * 5, '#00192638');
  for (const [x, z] of map.lights.concat(map.beacons[theme])) {
    line(x, z, x - 2.97, z + 1.95, '#07172165', 0.18);
    line(x - 3.55, z + 1.95, x - 2.4, z + 1.95, '#06131d66', 0.31);
    spot(x, z, 5, lab ? '#36e3ff76' : '#ff842c77');
    spot(x, z, 2.45, lab ? '#59d3fe80' : '#ffb54b8a');
  }
  for (let k = 0; k < 4; k++) {
    rect(-half, -half, 84, half - map.limit, '#00192199');
    rect(-25, -25, 50, 0.1, '#e59d46');
    for (let j = -25; j < 25; j++) line(j, -25, j + 0.38, -24.65, '#f7cd82a8', 0.19);
    c.rotate(Math.PI / 2);
  }
  c.resetTransform();
  const data = c.getImageData(0, 0, pixels, pixels);
  for (let i = 0; i < data.data.length; i += 4) {
    const grain = (rand() - 0.5) * (farm ? 21 : 12);
    for (let channel = 0; channel < 3; channel++) data.data[i + channel] += grain;
  }
  c.putImageData(data, 0, 0);
  writeFileSync('godot/ground/' + theme + '.webp', canvas.toBuffer('image/webp', 86));
}

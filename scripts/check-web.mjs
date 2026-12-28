import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import catalog from '../godot/catalog.json' with { type: 'json' };

const site = 'https://zombies.tlolabs.com/';
const root = process.argv[2] ?? 'dist';
const file = (name) => join(root, name);
const read = (name) => readFileSync(file(name), 'utf8');
const exists = (name) => assert.ok(statSync(file(name)).size > 0, 'Empty file ' + name);
const html = read('index.html');
const shell = read('engine/mission.html');
assert.ok(html.includes('<title>Extermination Protocol</title>'));
assert.ok(html.includes('property="og:image" content="' + site + 'share-card.jpg"'));
assert.ok(html.includes('rel="canonical" href="' + site + '"'));
assert.ok(!shell.includes('$GODOT_'));
assert.ok(shell.includes('threads: false'));
assert.ok(shell.includes('src="mission.js"'));
assert.ok(shell.includes('parent.strikeTeam'));
const config = JSON.parse(shell.match(/const config = (\{.*\});/)[1]);
for (const ext of ['wasm', 'pck']) {
  const name = 'mission.' + ext;
  assert.equal(statSync(file('engine/' + name)).size, config.fileSizes[name], 'Mismatched ' + name);
}
assert.ok(WebAssembly.validate(readFileSync(file('engine/mission.wasm'))));
assert.equal(readFileSync(file('engine/mission.pck')).toString('ascii', 0, 4), 'GDPC');
for (const name of [
  'mission.js',
  'mission.audio.worklet.js',
  'mission.audio.position.worklet.js',
  'Godot-LICENSES.txt',
  'barlow-LICENSE.txt',
  'barlow-condensed-LICENSE.txt',
]) {
  exists('engine/' + name);
}
for (const m of html.matchAll(/(?:href|src)="(\.\/[^"]+)"/g)) {
  const asset = m[1];
  exists(asset);
  if (!asset.endsWith('.css')) continue;
  for (const match of read(asset).matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
    exists(join(dirname(asset), match[1]));
  }
}
for (const mission of Object.values(catalog.missions)) exists(mission.art);
for (const name of ['insignia.svg', 'game-assets/pulse.mp3']) exists(name);
for (const { src } of JSON.parse(read('site.webmanifest')).icons) exists(src);
const preview = await loadImage(file('share-card.jpg'));
assert.deepEqual([preview.width, preview.height], [1200, 630]);
const icon = await loadImage(file('apple-touch-icon.png'));
assert.deepEqual([icon.width, icon.height], [180, 180]);
const context = createCanvas(180, 180).getContext('2d');
context.drawImage(icon, 0, 0);
const pixels = context.getImageData(0, 0, 180, 180).data;
for (let i = 3; i < pixels.length; i += 4)
  assert.equal(pixels[i], 255, 'Home screen icon must be opaque');
console.log(
  'Verified Godot WebAssembly, game pack, single-threaded shell, local assets, share metadata and Apple icon in ' +
    root,
);

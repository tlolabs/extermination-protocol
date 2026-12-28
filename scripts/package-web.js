import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { loadImage } from '@napi-rs/canvas';
import { unzipSync, zipSync } from 'fflate';
import { JSDOM } from 'jsdom';

const { name, version } = JSON.parse(await readFile('package.json', 'utf8'));
const filename = `${name}-v${version}-web.zip`;
const site = 'https://zombiesv1.tlolabs.com/';
const files = Object.create(null);
async function add(path) {
  const bytes = await readFile(`dist/${path}`);
  assert(bytes.length, `Empty deployment file: ${path}`);
  files[path] = bytes;
}

// Only include the web build. Local files and original art do not belong in the ZIP.
await add('index.html');
await add('third-party-licenses.txt');
await add('site.webmanifest');
await add('favicon.svg');
for (const entry of (await readdir('dist/assets')).sort()) {
  if (/^[\w-]+\.(js|css)$/.test(entry)) await add(`assets/${entry}`);
}
for (const setting of ['countryside', 'city', 'laboratory']) {
  const path = `game-assets/${setting}-command-art.webp`;
  await add(path);
  await loadImage(files[path]);
}

const document = new JSDOM(files['index.html'], { url: site }).window.document;
const card = new URL('share-card.jpg', site).href;
assert.equal(document.querySelector('link[rel="canonical"]')?.href, site);
assert.equal(document.querySelector('meta[property="og:url"]')?.content, site);
assert.equal(
  document.querySelector('meta[property="og:image"]')?.content,
  card,
);
assert.equal(
  document.querySelector('meta[name="twitter:image"]')?.content,
  card,
);
assert.equal(
  document.querySelector('meta[property="og:image:width"]')?.content,
  '1200',
);
assert.equal(
  document.querySelector('meta[property="og:image:height"]')?.content,
  '630',
);
assert.equal(
  document.querySelector('link[rel="apple-touch-icon"][sizes="180x180"]')?.href,
  site + 'apple-touch-icon.png',
);
assert.equal(
  document.querySelector('meta[property="og:image:type"]')?.content,
  'image/jpeg',
);
assert.equal(
  document.querySelector('link[rel="icon"][type="image/svg+xml"]')?.href,
  site + 'favicon.svg',
);
for (const size of [16, 32]) {
  const icon = document.querySelector(
    `link[rel="icon"][sizes="${size}x${size}"]`,
  );
  assert.equal(icon?.href, site + `favicon-${size}.png`);
}
const entry = document.querySelector('script[type="module"][src]');
assert(entry);
assert(document.querySelector('link[rel="stylesheet"]'));
assert.equal(
  document.querySelector('link[rel="manifest"]')?.href,
  site + 'site.webmanifest',
);

for (const [path, width, height = width] of [
  ['share-card.jpg', 1200, 630],
  ['apple-touch-icon.png', 180],
  ['favicon-16.png', 16],
  ['favicon-32.png', 32],
  ['icon-192.png', 192],
  ['icon-512.png', 512],
]) {
  await add(path);
  const image = await loadImage(files[path]);
  assert.deepEqual(
    [image.width, image.height],
    [width, height],
    `Incorrect dimensions for ${path}`,
  );
}
for (const link of document.querySelectorAll(
  'script[src], link[href]:not([rel="canonical"])',
)) {
  const path = link.getAttribute('href') ?? link.getAttribute('src');
  assert(
    path.startsWith('./') && files[path.slice(2)],
    `Broken local URL: ${path}`,
  );
}
// The menu loads Phaser on demand. A stale chunk with a different hash
// would leave the menu working but fail as soon as a player deploys.
const entryPath = entry.getAttribute('src').slice(2);
const missionFiles = Object.keys(files).filter((path) =>
  /^assets\/phaser-mission-[\w-]+\.js$/.test(path),
);
assert.equal(missionFiles.length, 1, 'Expected one mission bundle');
assert(
  files[entryPath].includes('./' + missionFiles[0].slice('assets/'.length)),
  'Mission bundle does not match the entry script',
);
const manifest = JSON.parse(files['site.webmanifest']);
assert.equal(manifest.start_url, './');
for (const size of [192, 512]) {
  assert(
    manifest.icons.some(
      (icon) =>
        icon.src === `icon-${size}.png` &&
        icon.sizes === `${size}x${size}` &&
        icon.type === 'image/png',
    ),
  );
}
for (const icon of manifest.icons)
  assert(files[icon.src], `Missing icon: ${icon.src}`);

// Fixed local ZIP timestamps keep identical builds byte-for-byte reproducible.
const zip = zipSync(files, { level: 9, mtime: new Date(2000, 0, 1) });
const extracted = unzipSync(zip);
for (const [path, expected] of Object.entries(files)) {
  assert(
    expected.equals(extracted[path]),
    `ZIP verification failed for ${path}`,
  );
}
const checksum =
  createHash('sha256').update(zip).digest('hex') + '  ' + filename + '\n';
await mkdir('release', { recursive: true });
await writeFile(`release/${filename}`, zip);
await writeFile(`release/${filename}.sha256`, checksum);
console.log(
  `Verified ${Object.keys(files).length} files in release/${filename} (${zip.length} bytes)`,
);
console.log(checksum.trim());

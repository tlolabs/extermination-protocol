// These checks run from a source checkout without Godot or npm ci.
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import {
  createDefaultSave,
  migrateSave,
  MISSIONS,
  MISSION_ORDER,
  selectNestSites,
  WEAPONS,
} from '../lib/game-model.ts';
import arena from '../godot/arena.json' with { type: 'json' };

const file = (name) => readFileSync(name, 'utf8');

test('a lost WebGL context shows the retry panel without an additional engine reload alert', () => {
  const canvas = new EventTarget();
  const errors = [];
  const field = { failure: (message) => errors.push(message) };
  class Engine {
    static getMissingFeatures() {
      return [];
    }
    async startGame() {
      // The stock Web export adds a blocking reload alert at startup.
      canvas.addEventListener('webglcontextlost', () => errors.push('blocking alert'));
    }
  }
  const script = file('godot/shell.html')
    .split('<script>')[1]
    .split('</script>')[0]
    .replace('$GODOT_CONFIG', '{}')
    .replace('$GODOT_THREADS_ENABLED', 'false');
  runInNewContext(script, {
    Engine,
    window: {},
    parent: { strikeTeam: field },
    document: { getElementById: () => canvas },
    innerWidth: 390,
    innerHeight: 844,
    devicePixelRatio: 3,
    addEventListener() {},
  });
  assert.equal(canvas.width, 780);
  assert.equal(canvas.height, 1688);
  assert.equal(field.pixelRatio, 2);
  canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
  assert.equal(errors.length, 1);
  assert.match(errors[0], /Graphics context lost/);
});

test('the host, mission catalog and Godot maps agree on the campaign', () => {
  const save = createDefaultSave(158);
  assert.deepEqual(MISSION_ORDER, Object.keys(MISSIONS));
  assert.equal(MISSION_ORDER.length, 3);
  for (const id of MISSION_ORDER) {
    const mission = MISSIONS[id];
    assert.equal(mission.id, id);
    assert.equal(mission.siteCount, arena.sites.length);
    assert.ok(statSync('public/' + mission.art).size > 0);
    const walls = [...arena.blocks, ...arena.layouts[mission.objectiveKind]];
    for (const [x, z] of [...arena.sites, [0, 0]]) {
      assert.ok(Math.max(Math.abs(x), Math.abs(z)) <= arena.limit);
      for (const [kind, cx, cz, w, d] of walls) {
        assert.ok(
          Math.abs(x - cx) > w / 2 + 0.43 || Math.abs(z - cz) > d / 2 + 0.43,
          id + ' blocks a mission site with a ' + kind,
        );
      }
    }
    const sites = selectNestSites(save.missionSeeds[id], mission.objectiveCount, mission.siteCount);
    assert.equal(new Set(sites).size, 3);
    const checkpoint = {
      missionId: id,
      seed: save.missionSeeds[id],
      completedSites: [sites[2], sites[0]],
      health: [42, 47],
      inventories: save.inventories,
      teamPoints: 23,
    };
    const resumed = migrateSave(JSON.parse(JSON.stringify({ ...save, checkpoint })));
    assert.deepEqual(new Set(resumed.checkpoint.completedSites), new Set(checkpoint.completedSites));
    assert.equal(resumed.checkpoint.teamPoints, 23);
    assert.deepEqual(resumed.checkpoint.health, [42, 47]);
  }
  for (const inventory of save.inventories) {
    assert.deepEqual(Object.keys(inventory.ammo), Object.keys(WEAPONS));
    for (const id of inventory.loadout) assert.ok(inventory.unlocked.includes(id));
  }
});

test('legacy progress and settings survive introduction of the isometric camera', () => {
  const migrated = migrateSave({
    version: 1,
    seed: 158,
    clears: 1,
    points: 81,
    settings: { musicVolume: 0, screenShake: false, bindings: { p1Fire: 'f' } },
    checkpoint: { seed: 158, destroyedNests: 2, teamPoints: 5 },
  });
  assert.deepEqual(migrated.completedMissions, ['dead-harvest']);
  assert.equal(migrated.points, 81);
  assert.equal(migrated.settings.cameraZoom, 1);
  assert.equal(migrated.settings.musicVolume, 0);
  assert.equal(migrated.settings.screenShake, false);
  assert.equal(migrated.settings.bindings.p1Fire, 'F');
  assert.equal(migrated.checkpoint.completedObjectives, 2);
  assert.deepEqual(selectNestSites(migrated.checkpoint.seed), [1, 5, 3]);
});

test('static social metadata and home screen icons work without executing JavaScript', () => {
  const html = file('index.html');
  const origin = 'https://zombies.tlolabs.com/';
  const meta = (key) => html.split(key + '" content="')[1]?.split('"')[0];
  assert.equal(meta('og:title'), 'Extermination Protocol');
  assert.equal(meta('apple-mobile-web-app-title'), 'Extermination Protocol');
  assert.equal(meta('og:url'), origin);
  assert.ok(html.includes('rel="canonical" href="' + origin + '"'));
  for (const name of ['og:image', 'og:image:secure_url', 'twitter:image']) {
    assert.equal(meta(name), origin + 'share-card.jpg');
  }
  const card = readFileSync('public/share-card.jpg');
  assert.equal(card.readUInt16BE(0), 0xffd8);
  // Read the SOF header of a baseline or progressive JPEG.
  let offset = 2;
  while (offset + 9 < card.length && ![0xffc0, 0xffc2].includes(card.readUInt16BE(offset))) {
    offset += 2 + card.readUInt16BE(offset + 2);
  }
  assert.equal(card.readUInt16BE(offset + 7), 1200);
  assert.equal(card.readUInt16BE(offset + 5), 630);
  assert.equal(meta('og:image:width'), '1200');
  assert.equal(meta('og:image:height'), '630');
  const manifest = JSON.parse(file('public/site.webmanifest'));
  assert.equal(manifest.name, meta('og:title'));
  assert.equal(manifest.display, 'standalone');
  for (const [name, size] of [
    ['apple-touch-icon.png', 180],
    ['favicon-16.png', 16],
    ['favicon-32.png', 32],
    ...manifest.icons.map(({ src, sizes }) => [src, Number(sizes.split('x')[0])]),
  ]) {
    const png = readFileSync('public/' + name);
    assert.equal(png.toString('ascii', 1, 4), 'PNG');
    assert.equal(png.readUInt32BE(16), size);
    assert.equal(png.readUInt32BE(20), size);
    if (size <= 180) assert.ok(html.includes('href="./' + name + '"'));
  }
  assert.ok(html.includes('rel="apple-touch-icon"'));
  assert.match(file('public/favicon.svg'), /<svg .*viewBox=/);
});

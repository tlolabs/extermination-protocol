import { existsSync, mkdirSync, readFileSync, copyFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const local = resolve('.tools/godot/Godot.app/Contents/MacOS/Godot');
const tools = [
  process.env.GODOT_BIN,
  local,
  'godot',
  'godot4',
  '/Applications/Godot.app/Contents/MacOS/Godot',
];
const editor = tools.find(
  (bin) => bin && spawnSync(bin, ['--version'], { encoding: 'utf8' }).stdout?.startsWith('4.8.'),
);
if (!editor)
  throw new Error(
    'Install Godot 4.8 with matching Web templates and set GODOT_BIN to the editor executable. See README.md.',
  );

const env = { ...process.env };
if (editor === local) {
  mkdirSync('build/home', { recursive: true });
  env.HOME = resolve('build/home');
}
function run(...args) {
  const result = spawnSync(editor, ['--headless', '--path', 'godot', ...args], {
    encoding: 'utf8',
    env,
    maxBuffer: 8 * 1024 * 1024,
  });
  const output = result.stdout + result.stderr;
  if (result.status !== 0 || /(?:SCRIPT ERROR|SHADER ERROR|ERROR):/.test(output)) {
    throw result.error || new Error(output);
  }
  if (result.stderr) console.warn(result.stderr.trim());
  if (!args.includes('--import') && !args.includes('--export-release'))
    console.log(result.stdout.trim());
}

run('--import');
if (process.argv[2] === 'test') {
  run('--script', 'res://tests/mission_test.gd');
  run('--script', 'res://tests/view_test.gd');
  run('--script', 'res://tests/campaign_test.gd');
  run('--quit-after', '30');
} else {
  const dir = resolve('public/engine');
  mkdirSync(dir, { recursive: true });
  run('--export-release', 'Web', resolve(dir, 'mission.html'));
  run('--script', 'res://tests/licenses.gd', '--', resolve(dir, 'Godot-LICENSES.txt'));
  for (const family of ['barlow', 'barlow-condensed']) {
    copyFileSync(
      'node_modules/@fontsource/' + family + '/LICENSE',
      resolve(dir, family + '-LICENSE.txt'),
    );
  }
  for (const name of [
    'mission.html',
    'mission.pck',
    'mission.js',
    'mission.wasm',
    'Godot-LICENSES.txt',
  ]) {
    const target = resolve(dir, name);
    if (!existsSync(target) || !statSync(target).size) throw new Error('Missing Godot web file ' + name);
  }
  if (readFileSync(resolve(dir, 'mission.html'), 'utf8').includes('$GODOT_'))
    throw new Error('Incomplete Web shell substitution');
  console.log('Godot Web export ready in public/engine');
}

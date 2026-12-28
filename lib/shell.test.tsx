// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import GameApp from '../components/game-app';
import { createDefaultSave } from './game-model';

const key = 'extermination-protocol-save-v1';
let root: Root;
let app: HTMLElement;
function click(text: string) {
  const control = Array.from(app.querySelectorAll('button')).find(
    (button) =>
      (button.textContent?.trim() === text || button.getAttribute('aria-label') === text) &&
      !button.disabled,
  );
  if (!control) throw new Error('Missing enabled control ' + text);
  act(() => control.click());
}
function escape() {
  act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
  });
}
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  app = document.createElement('div');
  document.body.append(app);
  root = createRoot(app);
});
afterEach(() => {
  act(() => root.unmount());
  app.remove();
  localStorage.clear();
  document.querySelector('link[rel=canonical]')?.remove();
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function deploy() {
  act(() => root.render(<GameApp />));
  expect(app.querySelector('h1 img')?.getAttribute('alt')).toBe('Extermination Protocol');
  click('Play campaign');
  expect(app.querySelectorAll('.mission-list button:disabled')).toHaveLength(2);
  click('Deploy squad');
  expect(app.querySelector('iframe')?.getAttribute('src')).toBe('./engine/mission.html');
  return window.strikeTeam!;
}

it('accepts a Godot checkpoint, pauses, applies live settings and resumes the saved campaign', () => {
  const client = deploy();
  const config = JSON.parse(client.config());
  expect(config.sites).toHaveLength(3);
  const cp = {
    seed: config.seed,
    missionId: config.missionId,
    completedSites: config.sites.slice(-1),
    completedObjectives: 1,
    health: [70, 80],
    teamPoints: 17,
    inventories: config.inventories,
  };
  act(() => client.send('checkpoint', JSON.stringify(cp)));
  expect(JSON.parse(localStorage.getItem(key)!).checkpoint).toEqual(cp);
  escape();
  expect(JSON.parse(client.read()).paused).toBe(true);
  click('Settings');
  const mute = app.querySelector<HTMLInputElement>('[aria-label="Mute all sound"]')!;
  act(() => mute.click());
  expect(JSON.parse(client.read()).settings.muted).toBe(true);
  escape();
  click('Resume mission');
  expect(JSON.parse(client.read()).paused).toBe(false);
  escape();
  click('Return to menu');
  expect(window.strikeTeam).toBeUndefined();
  click('Resume campaign');
  click('Deploy from checkpoint');
  expect(JSON.parse(window.strikeTeam!.config()).completed).toEqual(cp.completedSites);
});

it('credits one result, opens the next operation and ignores stale iframe messages', () => {
  const client = deploy();
  const config = JSON.parse(client.config());
  const result = JSON.stringify({
    missionId: config.missionId,
    inventories: config.inventories,
    won: true,
    score: 41,
    kills: [21, 20],
    revives: [0, 0],
    accuracy: [100, 100],
    elapsed: 62,
  });
  act(() => {
    client.send('result', result);
    client.send('result', result);
  });
  expect(app.textContent).toContain('Squad extracted');
  expect(JSON.parse(localStorage.getItem(key)!).points).toBe(41);
  click('Next mission');
  expect(app.querySelector('.mission-list [aria-pressed=true]')?.textContent).toContain('Broken Convoy');
  click('Deploy squad');
  expect(JSON.parse(window.strikeTeam!.config()).missionId).toBe('broken-convoy');
});

it('handles failed WebGL startup and leaves campaign progress intact', () => {
  localStorage.setItem(key, JSON.stringify({ ...createDefaultSave(34), points: 52 }));
  const client = deploy();
  act(() => client.failure('WebGL 2 unavailable'));
  expect(app.textContent).toContain('WebGL 2 unavailable');
  expect(window.strikeTeam).toBeUndefined();
  expect(app.querySelector('iframe')).toBeNull();
  click('Retry');
  expect(app.querySelectorAll('iframe')).toHaveLength(1);
  expect(window.strikeTeam).toBeDefined();
  expect(window.strikeTeam).not.toBe(client);
  act(() => client.failure('stale callback'));
  expect(JSON.parse(client.read()).paused).toBe(true);
  expect(app.textContent).not.toContain('stale callback');
  click('Back to menu');
  expect(app.textContent).toContain('52');
});

it('releases the loading frame on timeout and the live frame on WebGL failure', () => {
  vi.useFakeTimers();
  const first = deploy();
  act(() => {
    vi.advanceTimersByTime(90_001);
  });
  expect(window.strikeTeam).toBeUndefined();
  expect(app.querySelector('iframe')).toBeNull();
  expect(app.textContent).toContain('timed out');
  click('Retry');
  const second = window.strikeTeam!;
  ready(second);
  ready(first);
  act(() => {
    vi.advanceTimersByTime(90_001);
  });
  expect(window.strikeTeam).toBe(second);
  expect(app.querySelectorAll('iframe')).toHaveLength(1);
  click('Pause mission');
  click('Settings');
  act(() => second.failure('Graphics context lost'));
  expect(window.strikeTeam).toBeUndefined();
  expect(app.querySelector('iframe')).toBeNull();
  expect(app.querySelector('dialog')).toBeNull();
  expect(app.textContent).toContain('Graphics context lost');
  escape();
  expect(app.textContent).toContain('Play campaign');
});

it('keeps a progressing download alive on a slow connection and times out a stall', () => {
  vi.useFakeTimers();
  const client = deploy();
  act(() => {
    vi.advanceTimersByTime(80_000);
    client.progress(0.4);
    vi.advanceTimersByTime(80_000);
    client.progress(0.8);
  });
  expect(window.strikeTeam).toBe(client);
  expect(app.textContent).toContain('80%');
  act(() => {
    vi.advanceTimersByTime(80_000);
    client.progress(0.8);
    vi.advanceTimersByTime(10_001);
  });
  expect(window.strikeTeam).toBeUndefined();
  expect(app.textContent).toContain('timed out');
});

it('focuses the selected binding for keyboard capture and names it accessibly', () => {
  act(() => root.render(<GameApp />));
  click('Settings');
  click('Change binding for P1 up, currently W');
  const target = app.querySelector('button.listening');
  expect(target).toBeTruthy();
  expect(document.activeElement).toBe(target);
  act(() => {
    target!.dispatchEvent(new KeyboardEvent('keydown', { code: 'Numpad8', bubbles: true }));
  });
  expect(target?.textContent).toBe('NUM EIGHT');
  expect(target?.getAttribute('aria-label')).toContain('currently NUM EIGHT');
  expect(JSON.parse(localStorage.getItem(key)!).settings.bindings.p1Up).toBe('NUMPAD_EIGHT');
});

it('formats remapped movement keys consistently in the HUD and field manual', () => {
  const save = createDefaultSave(18);
  save.settings.bindings.p1Up = 'NUMPAD_EIGHT';
  localStorage.setItem(key, JSON.stringify(save));
  ready(deploy());
  expect(app.querySelector('.radio')?.textContent).toContain('NUM EIGHT A S D');
  click('Pause mission');
  click('Return to menu');
  click('Field manual');
  expect(app.querySelector('.bindings')?.textContent).toContain('NUM EIGHT A S D');
});

it('opens keyboard and touch instructions, armory, settings and quick mute', () => {
  act(() => root.render(<GameApp />));
  click('Field manual');
  click('Touch');
  expect(app.textContent).toContain('Drag the left stick');
  click('Back');
  click('Mute sound');
  expect(JSON.parse(localStorage.getItem(key)!).settings.muted).toBe(true);
  click('Armory');
  expect(app.textContent).toContain('VX Disintegrator');
  escape();
  click('Settings');
  expect(app.querySelector('[aria-label="Camera zoom"]')).toBeTruthy();
});

function ready(client: NonNullable<Window['strikeTeam']>) {
  const player = {
    hp: 100,
    max: 100,
    slot: 0,
    weapon: 'pistol',
    loadout: ['pistol', 'rifle'],
    ability: 0,
    ammo: 999,
    revive: 0,
  };
  act(() =>
    client.send(
      'ready',
      JSON.stringify({
        active: false,
        phase: 'objectives',
        elapsed: 0,
        score: 0,
        completed: 0,
        squad: [
          { ...player, role: 'heavy', pos: [48, 30] },
          { ...player, role: 'scout', pos: [52, 30] },
        ],
        objectives: [[35, 40]],
        enemies: [[53, 43]],
        prompt: '',
        radio: '',
        warning: false,
      }),
    ),
  );
}

function touch(selector: string, action: string, pointerId: number, clientX = 50, clientY = 50) {
  const element = app.querySelector<HTMLElement>(selector)!;
  element.setPointerCapture = () => {};
  element.getBoundingClientRect = () => new DOMRect(0, 0, 100, 100);
  const event = new MouseEvent('pointer' + action, { bubbles: true, clientX, clientY });
  Object.assign(event, { pointerId, pointerType: 'touch' });
  act(() => {
    element.dispatchEvent(event);
  });
}

it('steers and fires with separate fingers and releases both on pause', () => {
  const client = deploy();
  ready(client);
  touch('.field-viewport', 'down', 3);
  expect(app.querySelector('.joystick')).toBeTruthy();
  touch('.joystick', 'down', 4, 50, 16);
  touch('.trigger.fire', 'down', 5);
  touch('.trigger.cycle', 'down', 6);
  touch('.trigger.cycle', 'up', 6);
  expect(JSON.parse(client.read()).input[0]).toMatchObject({ x: 0, y: -1, fire: true, cycle: true });
  touch('.joystick', 'move', 4, 84, 50);
  expect(JSON.parse(client.read()).input[0]).toMatchObject({ x: 1, y: 0, fire: true, cycle: false });
  click('Pause mission');
  expect(JSON.parse(client.read()).paused).toBe(true);
  click('Resume mission');
  expect(JSON.parse(client.read()).input[0]).toMatchObject({ x: 0, y: 0, fire: false, cycle: false });
  expect(document.activeElement).toBe(app.querySelector('.field-viewport'));
});

it('supports keyboard input with a denied Gamepad API and pauses on focus loss', () => {
  const client = deploy();
  ready(client);
  vi.stubGlobal('navigator', {
    getGamepads() {
      throw new DOMException('Denied', 'SecurityError');
    },
  });
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD' }));
  expect(JSON.parse(client.read()).input[0].x).toBe(1);
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD', ctrlKey: true }));
  expect(JSON.parse(client.read()).input[0].x).toBe(0);
  act(() => {
    window.dispatchEvent(new Event('blur'));
  });
  expect(JSON.parse(client.read()).paused).toBe(true);
  expect(app.textContent).toContain('Mission paused');
});

it('shares the published game URL even when the page is running in a preview', () => {
  const share = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { share });
  const canonical = document.createElement('link');
  canonical.rel = 'canonical';
  canonical.href = 'https://zombies.tlolabs.com/';
  document.head.appendChild(canonical);
  act(() => root.render(<GameApp />));
  click('Share game');
  expect(share).toHaveBeenCalledWith({
    title: 'Extermination Protocol',
    url: 'https://zombies.tlolabs.com/',
  });
});

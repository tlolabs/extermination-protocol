// @vitest-environment jsdom
import { StrictMode, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GameApp from '@/components/game-app';
import type { GameCanvasProps } from '@/components/game-canvas';
import { createDefaultSave, migrateSave, recordCheckpoint } from './game-model';

const createGame = vi.hoisted(() => vi.fn());
vi.mock('./phaser-mission', () => ({ createMissionGame: createGame }));

const key = 'extermination-protocol-save-v1';
let root: Root;
let current: GameCanvasProps;
const togglePause = vi.fn();
const updateSettings = vi.fn();
const destroy = vi.fn();

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  localStorage.clear();
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById('root')!);
  createGame.mockImplementation((_host, props: GameCanvasProps) => {
    current = props;
    return { togglePause, updateSettings, destroy };
  });
});

afterEach(async () => {
  await act(async () => root.unmount());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

async function mount() {
  await act(async () =>
    root.render(
      <StrictMode>
        <GameApp />
      </StrictMode>,
    ),
  );
}

function button(label: string) {
  const match = [...document.querySelectorAll('button')].find(
    (element) =>
      element.getAttribute('aria-label') === label ||
      element.textContent.trim().includes(label),
  );
  if (!match) throw new Error('Button missing: ' + label);
  return match;
}

async function click(label: string) {
  const element = button(label);
  expect(element.disabled).toBe(false);
  await act(async () => element.click());
}

async function press(code: string) {
  await act(async () => {
    window.dispatchEvent(
      new KeyboardEvent('keydown', { code, cancelable: true }),
    );
  });
}

function saved() {
  return migrateSave(JSON.parse(localStorage.getItem(key)!));
}

async function finish(won: boolean, score: number) {
  await act(async () =>
    current.onFinish({
      score,
      won,
      missionId: current.missionId,
      inventories: structuredClone(current.save.inventories),
      accuracy: [85, 75],
      kills: [score, 0],
      revives: [0, 0],
    }),
  );
}

describe('campaign shell', () => {
  it('pauses on focus loss, preserves live settings and restarts without the previous checkpoint', async () => {
    const save = createDefaultSave(11);
    save.completedMissions = ['dead-harvest'];
    localStorage.setItem(
      key,
      JSON.stringify(
        recordCheckpoint(save, {
          missionId: 'broken-convoy',
          seed: save.missionSeeds['broken-convoy'],
          completedObjectives: 1,
          teamPoints: 14,
          health: [90, 80],
          inventories: save.inventories,
        }),
      ),
    );
    await mount();
    await click('Resume operation');
    await click('Deploy squad');
    expect(createGame).toHaveBeenCalledTimes(1);
    expect(current.missionId).toBe('broken-convoy');
    await act(async () => {
      window.dispatchEvent(new Event('blur'));
    });
    expect(togglePause).toHaveBeenLastCalledWith(true);
    expect(document.querySelector('dialog')?.open).toBe(true);
    await click('Tactical Settings');
    await act(async () =>
      document.querySelector<HTMLInputElement>('#setting-flashes')!.click(),
    );
    expect(updateSettings.mock.lastCall?.[0].flashes).toBe(false);
    await press('Escape');
    expect(document.querySelector('dialog')?.open).toBe(true);
    await click('Restart Mission');
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(current.save.checkpoint).toBeNull();
    expect(current.save.settings.flashes).toBe(false);
    expect(saved().checkpoint).toBeNull();
    await press('Escape');
    await click('Abort Operation');
    expect(destroy).toHaveBeenCalledTimes(2);
    expect(button('Begin extermination')).toBeDefined();
  });

  it('banks carried points once on defeat and grants the campaign unlocks on victory', async () => {
    await mount();
    expect(button('Broken Convoy').disabled).toBe(true);
    await click('Begin extermination');
    await click('Deploy squad');
    const save = current.save;
    await act(async () =>
      current.onCheckpoint(
        recordCheckpoint(save, {
          missionId: 'dead-harvest',
          seed: save.missionSeeds['dead-harvest'],
          completedObjectives: 2,
          teamPoints: 16,
          health: [98, 71],
          inventories: save.inventories,
        }),
      ),
    );
    await finish(false, 18);
    expect(saved().points).toBe(18);
    expect(saved().checkpoint?.teamPoints).toBe(0);
    await click('Redeploy');
    await click('Deploy squad');
    expect(current.save.checkpoint?.teamPoints).toBe(0);
    await finish(true, 10);
    expect(saved().checkpoint).toBeNull();
    expect(saved().inventories[0].ammo.disintegrator).toBe(4);
    for (const mission of ['Broken Convoy', 'Zero Hour']) {
      await click('Back');
      await click(mission);
      await click('Begin extermination');
      await click('Deploy squad');
      await finish(true, 10);
    }
    expect(saved().clears).toBe(3);
    expect(saved().points).toBe(48);
    expect(saved().inventories[1].unlocked).toContain('minigun');
  });

  it('continues in memory and warns when storage is blocked', async () => {
    const blocked = () => {
      throw new DOMException('Storage disabled', 'SecurityError');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    await mount();
    expect(document.body.textContent).toContain('progress is temporary');
    await click('Begin extermination');
    await click('Deploy squad');
    await finish(true, 22);
    await click('Back');
    expect(button('Broken Convoy').disabled).toBe(false);
    expect(document.body.textContent).toContain('22 supply points');
  });

  it('returns to the menu if the mission bundle cannot start', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    createGame.mockImplementation(() => {
      throw new Error('Missing canvas');
    });
    await mount();
    await click('Begin extermination');
    await click('Deploy squad');
    expect(error).toHaveBeenCalledWith(
      'Mission failed to load',
      expect.any(Error),
    );
    expect(document.body.textContent).toContain(
      'Could not load the battlefield',
    );
    expect(button('Begin extermination')).toBeDefined();
  });
});

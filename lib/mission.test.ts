// @vitest-environment jsdom
import { createCanvas, Image } from '@napi-rs/canvas';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { GameCanvasProps, MissionOutcome } from '@/components/game-canvas';
import { FieldInput } from './controls';
import {
  createDefaultSave,
  migrateSave,
  MISSION_ORDER,
  unlockMinigun,
  type SaveGameV1,
} from './game-model';

// Give Phaser a real 2D context without a window or a GPU. The first frame
// renders normally. Advance subsequent simulation steps with a fixed clock.
beforeAll(() => {
  const canvases = new WeakMap<
    HTMLCanvasElement,
    ReturnType<typeof makeCanvas>
  >();
  function makeCanvas(element: HTMLCanvasElement) {
    const canvas = createCanvas(element.width || 1, element.height || 1);
    const ctx = canvas.getContext('2d');
    const draw = ctx.drawImage.bind(ctx);
    ctx.drawImage = (image: Image, ...args: [number, number]) => {
      draw(
        image instanceof HTMLCanvasElement ? backing(image) : image,
        ...args,
      );
    };
    return canvas;
  }
  function backing(element: HTMLCanvasElement): ReturnType<typeof makeCanvas> {
    const canvas = canvases.get(element) ?? makeCanvas(element);
    canvases.set(element, canvas);
    if (canvas.width !== element.width) canvas.width = element.width || 1;
    if (canvas.height !== element.height) canvas.height = element.height || 1;
    return canvas;
  }
  vi.stubGlobal('Image', Image);
  vi.stubGlobal(
    'CanvasRenderingContext2D',
    createCanvas(1, 1).getContext('2d').constructor,
  );
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    value(this: HTMLCanvasElement, kind: string) {
      return kind === '2d' ? backing(this).getContext('2d') : null;
    },
  });
});

let cleanup: (() => void) | undefined;
afterEach(() => {
  cleanup?.();
  cleanup = undefined;
  vi.restoreAllMocks();
});

async function deploy(props: Partial<GameCanvasProps>) {
  const Phaser = await import('phaser');
  const { createMissionGame } = await import('./phaser-mission');
  const step = vi.spyOn(Phaser.Game.prototype, 'step');
  const host = document.createElement('div');
  host.getBoundingClientRect = () => new DOMRect(0, 0, 960, 540);
  document.body.append(host);
  const controls = new FieldInput();
  const checkpoints: SaveGameV1[] = [];
  const results: MissionOutcome[] = [];
  const controller = createMissionGame(
    host,
    {
      missionId: 'dead-harvest',
      save: createDefaultSave(33),
      players: 1,
      soloRole: 'heavy',
      difficulty: 'easy',
      paused: false,
      onCheckpoint: (save) => checkpoints.push(save),
      onFinish: (result) => results.push(result),
      onLoadError: () => {
        throw new Error('Game did not load');
      },
      ...props,
    },
    controls,
  );
  await vi.waitFor(() => expect(step).toHaveBeenCalled(), { timeout: 5000 });
  const game = step.mock.contexts[0] as Phaser.Game;
  game.loop.stop();
  step.mockRestore();
  let time = 0;
  function tick(ms: number) {
    for (let i = 0; i < ms; i += 20) game.headlessStep((time += 20), 20);
  }
  function destroy() {
    controller.destroy();
    tick(20);
    expect(host.querySelector('canvas')).toBeNull();
    host.remove();
    cleanup = undefined;
  }
  cleanup = destroy;
  return { controller, controls, checkpoints, results, tick, destroy, game };
}

describe('Phaser campaign', () => {
  it('keeps both co-op players fighting with empty loadouts and reports defeat once', async () => {
    const save = createDefaultSave(33);
    for (const gear of save.inventories) {
      gear.loadout = ['rifle'];
      gear.ammo.rifle = 0;
    }
    const run = await deploy({ save, players: 2 });
    run.controls.press('Space', 'SPACE');
    run.controls.press('Numpad0', 'NUMPAD_ZERO');
    run.tick(6000);
    run.controls.clear();
    run.tick(150000);
    expect(run.results).toHaveLength(1);
    expect(run.results[0].won).toBe(false);
    expect(run.results[0].kills[0]).toBeGreaterThan(0);
    expect(run.results[0].kills[1]).toBeGreaterThan(0);
    expect(run.results[0].inventories[0].loadout).toEqual(['rifle']);
  });

  it.each(MISSION_ORDER)(
    'secures and reloads all objectives, then beats the boss in %s',
    async (missionId) => {
      const save = unlockMinigun(createDefaultSave(33));
      save.upgrades.health = 3;
      save.upgrades.armor = 3;
      save.upgrades.weapons.minigun = 3;
      for (const gear of save.inventories) gear.loadout = ['minigun', 'pistol'];
      // Use the same known three sites for each objective type.
      save.missionSeeds[missionId] = 33;
      const run = await deploy({ save, missionId });
      const { controls, tick } = run;
      controls.press('space', 'fire');
      controls.press('use', 'interact');
      function walk(x: number, y: number) {
        controls.move({ x: Math.sign(x), y: 0 });
        tick((Math.abs(x) / 177) * 1000);
        controls.move({ x: 0, y: Math.sign(y) });
        tick((Math.abs(y) / 177) * 1000);
        controls.move({ x: 0, y: 0 });
        tick(6500);
      }
      walk(310, 270);
      walk(110, -700);
      walk(-550, -75);
      expect(
        run.checkpoints.map((state) => state.checkpoint?.completedObjectives),
      ).toEqual([1, 2, 3]);
      const checkpoint = migrateSave(
        JSON.parse(JSON.stringify(run.checkpoints[2])),
      );
      expect(checkpoint.checkpoint?.completedSites).toEqual([5, 2, 1]);
      run.destroy();

      const retry = await deploy({ save: checkpoint, missionId, paused: true });
      retry.tick(30000);
      expect(retry.results).toHaveLength(0);
      retry.controller.togglePause(false);
      retry.controls.press('space', 'fire');
      retry.controls.press('q', 'ability');
      retry.controls.move({ x: 1, y: 0 });
      retry.tick(2700);
      retry.controls.move({ x: 0, y: 0 });
      retry.tick(19000);
      expect(retry.results).toHaveLength(1);
      expect(retry.results[0]).toMatchObject({ won: true, missionId });
      expect(retry.results[0].score).toBeGreaterThan(
        checkpoint.checkpoint!.teamPoints,
      );
      expect(retry.checkpoints).toHaveLength(0);
    },
  );
});

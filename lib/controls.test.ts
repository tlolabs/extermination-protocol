// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BINDINGS,
  FieldInput,
  loadBindings,
  phaserKey,
  rebind,
  stickVector,
} from './controls';
import { fieldZoom, hudLayout } from './viewport';

describe('operator inputs', () => {
  it('distinguishes both Enter keys and records very short taps once', () => {
    const input = new FieldInput();
    const keys = rebind(DEFAULT_BINDINGS, 'p1Revive', 'ENTER');
    const key = (code: string, type = 'keydown') =>
      input.keyboard(new KeyboardEvent(type, { code }), keys);
    key('NumpadEnter');
    expect(input.read(keys).map((player) => player.interact)).toEqual([
      false,
      true,
    ]);
    key('NumpadEnter', 'keyup');
    key('Enter');
    key('Enter', 'keyup');
    expect(input.read(keys).map((player) => player.interact)).toEqual([
      true,
      false,
    ]);
    expect(input.read(keys).map((player) => player.interact)).toEqual([
      false,
      false,
    ]);
  });

  it('swaps a shared binding and rejects unsupported or reserved keys', () => {
    const swapped = rebind(DEFAULT_BINDINGS, 'p1Fire', 'UP');
    expect(swapped.p1Fire).toBe('UP');
    expect(swapped.p2Up).toBe('SPACE');
    expect(loadBindings(swapped)).toEqual(swapped);
    for (const code of ['Tab', 'Escape', 'Digit1', 'Numpad7', 'Unidentified']) {
      expect(rebind(swapped, 'p1Fire', phaserKey(code))).toBe(swapped);
    }
    expect(loadBindings({ p1Up: 'nonsense', p1Down: 'NUMPAD_FOUR' })).toEqual(
      DEFAULT_BINDINGS,
    );
    expect(phaserKey('Slash')).toBe('FORWARD_SLASH');
  });

  it('keeps multiple pointers independent and clears inputs on pause', () => {
    const input = new FieldInput();
    input.move(stickVector(-70, 0, 50));
    input.press('1', 'fire');
    input.press('2', 'cycle');
    input.release('2');
    expect(input.read(DEFAULT_BINDINGS)[0]).toMatchObject({
      x: -1,
      fire: true,
      cycle: true,
    });
    expect(input.read(DEFAULT_BINDINGS)[0]).toMatchObject({
      x: -1,
      fire: true,
      cycle: false,
    });
    input.clear();
    expect(input.read(DEFAULT_BINDINGS)[0]).toMatchObject({
      x: 0,
      y: 0,
      fire: false,
      cycle: false,
    });
    expect(stickVector(1, 1, 20)).toEqual({ x: 0, y: 0 });
  });

  it('preserves both operators’ weapon slots and maps gamepad input', () => {
    const input = new FieldInput();
    input.press('Digit4', 'FOUR');
    input.press('Numpad5', 'NUMPAD_FIVE');
    expect(input.read(DEFAULT_BINDINGS).map((player) => player.slot)).toEqual([
      3, 1,
    ]);
    input.clear();
    const pad = {
      axes: [0.7, 0],
      buttons: Array.from({ length: 16 }, (_, n) => ({
        pressed: [0, 2, 13].includes(n),
      })),
    };
    expect(input.read(DEFAULT_BINDINGS, [pad])[0]).toMatchObject({
      x: 0.7,
      fire: true,
      ability: false,
      interact: true,
      slot: 2,
    });
  });
});

describe('mission viewport', () => {
  it.each([
    [320, 560],
    [393, 780],
    [568, 280],
    [740, 350],
    [1024, 768],
    [1920, 1080],
  ])(
    'keeps map, subtitles and separated operators in bounds at %ix%i',
    (width, height) => {
      for (const scale of [0.75, 1, 1.5]) {
        const hud = hudLayout(width, height, scale, true);
        expect(hud.mapX).toBeGreaterThan(210);
        expect((hud.mapX + 154 * hud.mapScale) * hud.ui).toBeLessThan(width);
        expect(hud.radioWidth).toBeGreaterThan(110);
        expect(hud.radioY * hud.ui).toBeLessThan(height);
        expect(hud.radioY).toBeGreaterThan(hud.bossY);
      }
      for (const [dx, dy] of [
        [690, 0],
        [0, 690],
        [480, 480],
      ]) {
        const zoom = fieldZoom(width, height, dx, dy);
        expect((dx + 100) * zoom).toBeLessThan(width);
        expect((dy + 120) * zoom).toBeLessThan(height);
      }
    },
  );
});

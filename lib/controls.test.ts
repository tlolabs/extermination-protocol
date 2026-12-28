import { expect, it } from 'vitest';
import { Controls } from './controls';
import { DEFAULT_BINDINGS } from './game-model';

it('retains quick taps between frames and resets held controls on pause', () => {
  const controls = new Controls();
  controls.press('D');
  controls.press('cycle');
  controls.held.delete('cycle');
  expect(controls.read(DEFAULT_BINDINGS, []).input[0]).toMatchObject({ cycle: true, x: 1 });
  expect(controls.read(DEFAULT_BINDINGS, []).input[0]).toMatchObject({ cycle: false, x: 1 });
  controls.reset();
  expect(controls.read(DEFAULT_BINDINGS, []).input[0].x).toBe(0);
});

it('keeps co-op, digital weapon slots and multi-touch independent', () => {
  const c = new Controls();
  c.stick = [0.54, -0.72];
  for (const action of ['fire', 'use', 'LEFT', 'NUMPAD_FIVE', 'NUMPAD_ENTER']) c.press(action);
  const [first, second] = c.read(DEFAULT_BINDINGS, []).input;
  expect(first).toMatchObject({ x: 0.54, y: -0.72, use: true, fire: true, slot: -1 });
  expect(second).toMatchObject({ x: -1, y: 0, use: true, fire: false, slot: 1 });
});

it('preserves the intended target if a click finishes between physics ticks', () => {
  const input = new Controls();
  input.press('mouse');
  input.pointAt([0.17, 0.82]);
  input.release('mouse');
  input.pointAt();
  const tap = input.read(DEFAULT_BINDINGS, []);
  expect(tap).toMatchObject({ aim: [0.17, 0.82] });
  expect(tap.input[0].fire).toBe(true);
  expect(input.read(DEFAULT_BINDINGS, [])).toMatchObject({ aim: undefined });
});

it('keeps two gamepads distinct, ignores stick drift and edge-triggers Start', () => {
  const pad = (axes: number[], down: number[]) => ({
    connected: true,
    axes,
    buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: down.includes(i) })),
  });
  const sticks = new Controls();
  const pads = [null, pad([0.02, -0.1], [0, 9]), pad([0.5, -0.6], [1, 2, 15])];
  const first = sticks.read(DEFAULT_BINDINGS, pads);
  expect(first.pause).toBe(true);
  expect(first.input[0]).toMatchObject({ x: 0, y: 0, fire: true, slot: -1 });
  expect(first.input[1]).toMatchObject({
    x: 0.5,
    y: -0.6,
    fire: false,
    use: true,
    ability: true,
    slot: 1,
  });
  sticks.reset();
  expect(sticks.read(DEFAULT_BINDINGS, pads).pause).toBe(false);
  sticks.read(DEFAULT_BINDINGS, []);
  expect(sticks.read(DEFAULT_BINDINGS, pads).pause).toBe(true);
});

import { bindingName, type KeyBindings } from './game-model';

const slots = [
  ['ONE', 'TWO', 'THREE', 'FOUR'],
  ['NUMPAD_FOUR', 'NUMPAD_FIVE', 'NUMPAD_SIX', 'NUMPAD_SEVEN'],
];
const dpad = [12, 15, 13, 14];
export type TouchAction = 'ability' | 'use' | 'fire' | 'cycle';
export type Point = [number, number];
interface PadState {
  connected: boolean;
  axes: readonly number[];
  buttons: readonly { pressed: boolean }[];
}

export function keyLabel(key: string) {
  return key.replace('NUMPAD_', 'NUM ').replaceAll('_', ' ');
}

export function movementLabel(keys: KeyBindings, player: 'p1' | 'p2') {
  return (['Up', 'Left', 'Down', 'Right'] as const)
    .map((direction) => keyLabel(keys[`${player}${direction}`]))
    .join(' ');
}

// Both humans send screen-space actions. Godot converts their direction into
// ground movement and performs all hit tests in world space.
export class Controls {
  held = new Set<string>();
  tapped = new Set<string>();
  stick: Point = [0, 0];
  aim?: Point;
  private previousPause = false;
  private tapAim?: Point;

  pointAt(aim?: Point) {
    this.aim = aim;
    if (aim && this.tapped.has('mouse')) this.tapAim = aim;
  }

  move(stick: Point) {
    this.stick = stick;
  }

  release(action: string) {
    this.held.delete(action);
  }

  reset() {
    this.held.clear();
    this.tapped.clear();
    this.stick = [0, 0];
    this.aim = undefined;
    this.tapAim = undefined;
  }

  press(action: string) {
    this.held.add(action);
    this.tapped.add(action);
  }

  key(event: KeyboardEvent, bindings: KeyBindings) {
    const name = bindingName(event.code);
    if (!Object.values(bindings).includes(name) && !slots.some((keys) => keys.includes(name))) return;
    if (event.type === 'keyup') this.held.delete(name);
    else if (!event.repeat) this.press(name);
    event.preventDefault();
  }

  read(bindings: KeyBindings, pads: (PadState | null)[]) {
    const down = (name: string) => this.held.has(name) || this.tapped.has(name);
    const gamepads = pads.filter((pad) => pad?.connected);
    const start = gamepads.some((pad) => pad?.buttons[9]?.pressed);
    const pause = start && !this.previousPause;
    this.previousPause = start;
    const input = (['p1', 'p2'] as const).map((prefix, i) => {
      const pad = gamepads[i];
      const pressed = (index: number) => Boolean(pad?.buttons[index]?.pressed);
      const ax = pad?.axes[0] ?? 0,
        ay = pad?.axes[1] ?? 0;
      let x = Number(down(bindings[`${prefix}Right`])) - Number(down(bindings[`${prefix}Left`]));
      let y = Number(down(bindings[`${prefix}Down`])) - Number(down(bindings[`${prefix}Up`]));
      if (Math.hypot(ax, ay) > 0.18) {
        x = ax;
        y = ay;
      }
      if (i === 0 && Math.hypot(...this.stick) > 0.1) [x, y] = this.stick;
      return {
        x,
        y,
        fire:
          down(bindings[`${prefix}Fire`]) || pressed(0) || (i === 0 && (down('fire') || down('mouse'))),
        ability: down(bindings[`${prefix}Ability`]) || pressed(1) || (i === 0 && down('ability')),
        use: down(bindings[`${prefix}Revive`]) || pressed(2) || (i === 0 && down('use')),
        slot: slots[i].findIndex((key, index) => down(key) || pressed(dpad[index])),
        cycle: i === 0 && this.tapped.has('cycle'),
      };
    });
    const aim = this.aim ?? this.tapAim;
    this.tapped.clear();
    this.tapAim = undefined;
    return { input, pause, aim };
  }
}

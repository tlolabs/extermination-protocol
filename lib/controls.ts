const slots = [
  ['ONE', 'TWO', 'THREE', 'FOUR'],
  ['NUMPAD_FOUR', 'NUMPAD_FIVE', 'NUMPAD_SIX', 'NUMPAD_SEVEN'],
];
const dpad = [12, 15, 13, 14];
const digits = [
  'ZERO',
  'ONE',
  'TWO',
  'THREE',
  'FOUR',
  'FIVE',
  'SIX',
  'SEVEN',
  'EIGHT',
  'NINE',
];
const keys: Record<string, string> = {
  Space: 'SPACE',
  ArrowUp: 'UP',
  ArrowDown: 'DOWN',
  ArrowLeft: 'LEFT',
  ArrowRight: 'RIGHT',
  Enter: 'ENTER',
  NumpadEnter: 'NUMPAD_ENTER',
  ShiftLeft: 'SHIFT',
  ShiftRight: 'SHIFT',
  ControlLeft: 'CTRL',
  ControlRight: 'CTRL',
  AltLeft: 'ALT',
  AltRight: 'ALT',
  Backspace: 'BACKSPACE',
  PageUp: 'PAGE_UP',
  PageDown: 'PAGE_DOWN',
  End: 'END',
  Home: 'HOME',
  Insert: 'INSERT',
  Delete: 'DELETE',
  Minus: 'MINUS',
  Equal: 'PLUS',
  Backquote: 'BACKTICK',
  Comma: 'COMMA',
  Period: 'PERIOD',
  Semicolon: 'SEMICOLON',
  Quote: 'QUOTES',
  Slash: 'FORWARD_SLASH',
  Backslash: 'BACK_SLASH',
  BracketLeft: 'OPEN_BRACKET',
  BracketRight: 'CLOSED_BRACKET',
  NumpadAdd: 'NUMPAD_ADD',
  NumpadSubtract: 'NUMPAD_SUBTRACT',
  NumpadMultiply: 'NUMPAD_MULTIPLY',
  NumpadDivide: 'NUMPAD_DIVIDE',
  NumpadDecimal: 'NUMPAD_DECIMAL',
};
digits.forEach((digit, i) => {
  keys[`Digit${i}`] = digit;
  keys[`Numpad${i}`] = 'NUMPAD_' + digit;
});
const bindable = new Set(Object.values(keys));
for (const name of slots.flat()) bindable.delete(name);

// Keep the original Phaser save format, but read physical keys so Enter and
// NumpadEnter (both keyCode 13) and non-US keyboard layouts work consistently.
export function phaserKey(code: string) {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  return Object.hasOwn(keys, code) ? keys[code] : code.toUpperCase();
}

export const DEFAULT_BINDINGS = {
  p1Up: 'W',
  p1Down: 'S',
  p1Left: 'A',
  p1Right: 'D',
  p1Fire: 'SPACE',
  p1Ability: 'Q',
  p1Revive: 'E',
  p2Up: 'UP',
  p2Down: 'DOWN',
  p2Left: 'LEFT',
  p2Right: 'RIGHT',
  p2Fire: 'NUMPAD_ZERO',
  p2Ability: 'NUMPAD_ONE',
  p2Revive: 'NUMPAD_ENTER',
};
export type KeyBindings = typeof DEFAULT_BINDINGS;
type Action = keyof KeyBindings;

export function rebind(
  bindings: KeyBindings,
  action: Action,
  name: string,
): KeyBindings {
  if (!bindable.has(name) && !/^(?:[A-Z]|F(?:[1-9]|1[0-2]))$/.test(name))
    return bindings;
  const taken = (Object.keys(bindings) as Action[]).find(
    (other) => bindings[other] === name,
  );
  const next = { ...bindings };
  if (taken) next[taken] = bindings[action];
  next[action] = name;
  return next;
}

export function loadBindings(saved?: Partial<KeyBindings>) {
  let bindings = { ...DEFAULT_BINDINGS };
  for (const action of Object.keys(bindings) as Action[]) {
    const name = saved?.[action];
    if (typeof name === 'string')
      bindings = rebind(bindings, action, name.trim().toUpperCase());
  }
  return bindings;
}

export type TouchAction = 'fire' | 'ability' | 'interact' | 'cycle';
export interface OperatorInput {
  x: number;
  y: number;
  fire: boolean;
  ability: boolean;
  interact: boolean;
  slot: number;
  cycle: boolean;
}

export function stickVector(dx: number, dy: number, radius: number) {
  const distance = Math.hypot(dx, dy);
  if (radius <= 0 || distance < radius * 0.12) return { x: 0, y: 0 };
  const scale = Math.max(radius, distance);
  return { x: dx / scale, y: dy / scale };
}

type PadState = {
  axes: readonly number[];
  buttons: readonly { pressed: boolean }[];
};

function gamepads(): PadState[] {
  try {
    return Array.from(navigator.getGamepads?.() ?? []).filter(
      (pad): pad is Gamepad => !!pad?.connected,
    );
  } catch {
    // Embedded pages can deny access to controllers.
    return [];
  }
}

export class FieldInput {
  private held = new Map<string, string>();
  private taps = new Set<string>();
  private stick = { x: 0, y: 0 };

  move(stick: { x: number; y: number }) {
    this.stick = stick;
  }

  press(id: string, name: string) {
    this.held.set(id, name);
    this.taps.add(name);
  }

  release(id: string) {
    this.held.delete(id);
  }

  clear() {
    this.held.clear();
    this.taps.clear();
    this.stick = { x: 0, y: 0 };
  }

  keyboard(event: KeyboardEvent, bindings: KeyBindings) {
    if (event.type === 'keyup') {
      this.release(event.code);
      return;
    }
    if (
      event.defaultPrevented ||
      event.metaKey ||
      (event.target instanceof HTMLElement &&
        event.target.closest(
          'button, input, textarea, select, a[href], [contenteditable]',
        ))
    )
      return;
    const name = phaserKey(event.code);
    if (
      !Object.values(bindings).includes(name) &&
      !slots.some((row) => row.includes(name))
    )
      return;
    event.preventDefault();
    if (!event.repeat) this.press(event.code, name);
  }

  // Keep short taps until the next simulation step. Separate pointer IDs allow
  // firing and moving at once without a lifted finger cancelling the other.
  read(bindings: KeyBindings, pads = gamepads()): OperatorInput[] {
    const down = new Set([...this.held.values(), ...this.taps]);
    const frame = (['p1', 'p2'] as const).map((prefix, i) => {
      const pad = pads[i];
      const button = (index: number) => Boolean(pad?.buttons[index]?.pressed);
      const axis = stickVector(pad?.axes[0] ?? 0, pad?.axes[1] ?? 0, 1);
      let x =
        Number(down.has(bindings[`${prefix}Right`])) -
        Number(down.has(bindings[`${prefix}Left`]));
      let y =
        Number(down.has(bindings[`${prefix}Down`])) -
        Number(down.has(bindings[`${prefix}Up`]));
      if (axis.x || axis.y) ({ x, y } = axis);
      if (i === 0 && (this.stick.x || this.stick.y)) ({ x, y } = this.stick);
      return {
        x,
        y,
        fire:
          down.has(bindings[`${prefix}Fire`]) ||
          button(0) ||
          (i === 0 && down.has('fire')),
        ability:
          down.has(bindings[`${prefix}Ability`]) ||
          button(1) ||
          (i === 0 && down.has('ability')),
        interact:
          down.has(bindings[`${prefix}Revive`]) ||
          button(2) ||
          (i === 0 && down.has('interact')),
        slot: slots[i].findIndex(
          (name, index) => down.has(name) || button(dpad[index]),
        ),
        cycle: i === 0 && this.taps.has('cycle'),
      };
    });
    this.taps.clear();
    return frame;
  }
}

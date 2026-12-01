// Keyboard and pointer input. Held keys steer the player; one-shot presses (swing,
// eat, cook, build, pause, confirm) are queued as bit flags and taken once by the
// loop, so a press between two frames is never lost and never counted twice.
// The mouse position is tracked in world coordinates through the camera, so a
// click can gather, attack or place a building where the player points.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SWING = 4;
export const ACTION_EAT = 8;
export const ACTION_COOK = 16;
export const ACTION_BUILD_MENU = 32;
export const ACTION_MUTE = 64;
export const ACTION_RESTART = 128;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const SWING = new Set(['Space', 'KeyE']);
const EAT = new Set(['KeyQ']);
const COOK = new Set(['KeyX']);
const BUILD_MENU = new Set(['KeyB']);
const MUTE = new Set(['KeyM']);
const RESTART = new Set(['KeyR']);
const HOTBAR = new Set(['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6']);
const BUILD_KEYS = new Set(['Digit1', 'Digit2', 'Digit3', 'Digit4']);

export function createInput(canvas) {
  let up = false;
  let down = false;
  let left = false;
  let right = false;
  let sprint = false;
  let actions = 0;
  let hotbarSelect = -1;
  let buildSelect = -1;
  let mouseDown = false;
  let mouseWorldX = 0;
  let mouseWorldY = 0;
  /** Set by the loop each frame: turns screen pixels into world coordinates. */
  let toWorld = null;

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (SPRINT.has(event.code)) sprint = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (SWING.has(event.code)) {
      if (!event.repeat) actions |= ACTION_SWING;
    } else if (EAT.has(event.code)) {
      if (!event.repeat) actions |= ACTION_EAT;
    } else if (COOK.has(event.code)) {
      if (!event.repeat) actions |= ACTION_COOK;
    } else if (BUILD_MENU.has(event.code)) {
      if (!event.repeat) actions |= ACTION_BUILD_MENU;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (RESTART.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else if (HOTBAR.has(event.code)) {
      hotbarSelect = Number(event.code.slice(5)) - 1;
      // 1-4 double as build choices while the build bar is open; the loop
      // decides which one a press means from whether the bar is open.
      if (BUILD_KEYS.has(event.code)) buildSelect = Number(event.code.slice(5)) - 1;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (SPRINT.has(event.code)) sprint = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    up = false;
    down = false;
    left = false;
    right = false;
    sprint = false;
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!toWorld) return;
    const world = toWorld(event.clientX, event.clientY);
    mouseWorldX = world.x;
    mouseWorldY = world.y;
  });
  canvas.addEventListener('pointerdown', (event) => {
    if (!toWorld) return;
    const world = toWorld(event.clientX, event.clientY);
    mouseWorldX = world.x;
    mouseWorldY = world.y;
    mouseDown = true;
    if (event.button === 0) actions |= ACTION_SWING;
  });
  window.addEventListener('pointerup', () => {
    mouseDown = false;
  });

  return {
    /** The steering direction, normalised: x and y each in [-1, 1]. */
    direction() {
      const x = (right ? 1 : 0) - (left ? 1 : 0);
      const y = (down ? 1 : 0) - (up ? 1 : 0);
      if (x === 0 && y === 0) return { x: 0, y: 0 };
      const length = Math.hypot(x, y);
      return { x: x / length, y: y / length };
    },
    sprinting() {
      return sprint;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** A hotbar slot picked with 1-6 since the last call, or -1. */
    takeHotbar() {
      const taken = hotbarSelect;
      hotbarSelect = -1;
      return taken;
    },
    /** A build choice picked with 1-4 since the last call, or -1. */
    takeBuildSelect() {
      const taken = buildSelect;
      buildSelect = -1;
      return taken;
    },
    mouse() {
      return { x: mouseWorldX, y: mouseWorldY, down: mouseDown };
    },
    /** The loop hands in its screen-to-world mapping each frame. */
    setToWorld(fn) {
      toWorld = fn;
    },
  };
}

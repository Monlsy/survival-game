// EMBERWILD — every tuning number and colour in one place. The world is a fixed
// 2200x1500 top-down field; the renderer shows a 1280x720 window of it through a
// camera that follows the player, so no rule below depends on the screen size.

export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 2200, height: 1500 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One full day: 90 s daylight, 15 s dusk, 45 s night. */
export const DAY = { length: 150, daylight: 90, dusk: 15, night: 45 };

export const PLAYER = {
  radius: 16,
  walkSpeed: 210,
  sprintSpeed: 310,
  /** Axe reach in pixels. */
  reach: 78,
  /** Seconds between axe swings. */
  swingCooldown: 0.45,
  /** Damage one axe swing does to a wolf. */
  axeDamage: 12,
  /** Seconds of mercy after taking a bite. */
  invulnerable: 0.8,
};

export const VITALS = {
  maxHealth: 100,
  maxHunger: 100,
  /** Hunger drained per second while walking (100 per ~260 s). */
  hungerDrain: 0.385,
  /** Sprint multiplies the hunger drain. */
  sprintHunger: 1.8,
  /** Health lost per second while starving. */
  starveDamage: 2,
  /** Health regained per second while well fed. */
  fedRegen: 1.5,
  /** Health regained per second near fire or shelter while fed. */
  warmRegen: 3,
  /** Hunger above which the player counts as well fed. */
  fedAbove: 70,
};

/** What each gatherable node yields: hits to fell it, and what one hit gives. */
export const NODE = {
  tree: { hits: 3, give: 'wood', label: 'Wood' },
  rock: { hits: 3, give: 'stone', label: 'Stone' },
  bush: { hits: 3, give: 'berry', label: 'Berry' },
  grass: { hits: 1, give: 'fiber', label: 'Fiber' },
};

/** World generation: how many of each node a fresh world holds. */
export const GEN = {
  trees: 26,
  rocks: 14,
  bushes: 10,
  grass: 8,
  flowers: 40,
  tufts: 60,
  /** The pond's centre and radius; it blocks movement. */
  pond: { x: 1650, y: 1080, r: 130 },
  /** What grows back at each dawn. */
  regrow: { trees: 2, rocks: 1, bushes: 1 },
};

export const WOLF = {
  health: 30,
  bite: 12,
  biteCooldown: 1,
  stalkSpeed: 95,
  lungeSpeed: 420,
  /** How close a wolf gets before it starts circling. */
  stalkRange: 190,
  /** The lunge starts inside this range, after a telegraph. */
  lungeRange: 150,
  telegraph: 0.55,
  /** Wolves never enter a campfire's light. */
  fireKeepOut: 205,
  /** A kill drops this much raw meat. */
  meatDrop: 2,
  /** Axe swings to kill: health / axe damage = 3. */
  wallDamage: 5,
  wallAttackCooldown: 0.8,
};

/** Buildings: cost, and what they do. Cook needs a campfire nearby. */
export const BUILD = {
  campfire: { name: 'Campfire', cost: { wood: 5, stone: 3 }, light: 210, key: '1' },
  wall: { name: 'Wood Wall', cost: { wood: 4 }, health: 40, key: '2' },
  shelter: { name: 'Lean-to', cost: { wood: 8, fiber: 2 }, key: '3' },
  torch: { name: 'Torch', cost: { wood: 2, fiber: 1 }, light: 150, key: '4' },
};
export const BUILD_ORDER = ['campfire', 'wall', 'shelter', 'torch'];

/** What eating gives back. Raw meat is a bad bargain on purpose. */
export const FOOD = {
  berry: { hunger: 18, health: 0 },
  rawMeat: { hunger: 12, health: -4 },
  cookedMeat: { hunger: 45, health: 5 },
};

export const SCORE = { gather: 10, build: 25, wolf: 50, day: 100 };

/** From day 2, each day has this chance of rain, lasting this long. */
export const WEATHER = { chance: 0.25, minSeconds: 20, maxSeconds: 40 };

/** The hotbar's six slots, in order. */
export const SLOTS = ['wood', 'stone', 'berry', 'fiber', 'rawMeat', 'cookedMeat'];
export const SLOT_LABEL = {
  wood: 'Wood',
  stone: 'Stone',
  berry: 'Berry',
  fiber: 'Fiber',
  rawMeat: 'Raw Meat',
  cookedMeat: 'Cooked Meat',
};

export const PALETTE = {
  backdrop: '#0d0f14',
  grass: '#4a6b35',
  grassDark: '#3d5c2c',
  grassLight: '#5d8143',
  dirt: '#6b543a',
  water: '#2e5d6e',
  waterEdge: '#3f7d92',
  pine: '#2c5230',
  pineTrunk: '#5a4632',
  oak: '#5f7a2e',
  oakTrunk: '#6b4e33',
  rock: '#8d8d94',
  rockDark: '#6e6e75',
  berry: '#c94f6d',
  bush: '#3f6b2f',
  fiber: '#b8c25a',
  flower: '#d9a441',
  player: '#e07b39',
  playerDark: '#a85424',
  hood: '#c25e2a',
  wolf: '#5a5f6b',
  wolfDark: '#3c4048',
  wolfEye: '#e8b13c',
  fire: '#ff9a2e',
  fireCore: '#ffd23e',
  wall: '#8a6a44',
  shelter: '#7a5c38',
  panel: 'rgba(16, 19, 26, 0.88)',
  panelEdge: '#3a4152',
  text: '#f2ead8',
  muted: '#b9b09a',
  hp: '#d94f3d',
  hunger: '#e8a13c',
  barBack: 'rgba(0, 0, 0, 0.55)',
  toast: '#ffe9b0',
  night: 'rgba(8, 10, 26, 0.62)',
  dusk: 'rgba(214, 110, 44, 0.30)',
  rain: 'rgba(120, 140, 170, 0.35)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'emberwild.best';

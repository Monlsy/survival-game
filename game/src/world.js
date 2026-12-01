// EMBERWILD's rules and state, with no drawing and no browser in it: the player,
// the gatherable world, buildings, wolves, the day/night clock, hunger and score.
// step() advances one fixed step and returns what happened as bit flags, so the
// caller can react (sounds, announcements) without the world knowing about
// screens or sound. The screenshot scenes drive these same rules forward.

import {
  BUILD,
  BUILD_ORDER,
  DAY,
  FOOD,
  GEN,
  NODE,
  PLAYER,
  SCORE,
  SLOTS,
  VITALS,
  WEATHER,
  WOLF,
  WORLD,
} from './config.js';
import { pick, range } from './random.js';

export const EVENT_GATHER = 1;
export const EVENT_BUILD = 2;
export const EVENT_HIT = 4;
export const EVENT_WOLF_DOWN = 8;
export const EVENT_OVER = 16;
export const EVENT_EAT = 32;
export const EVENT_COOK = 64;
export const EVENT_DAY = 128;
export const EVENT_NIGHT = 256;
export const EVENT_HOWL = 512;
export const EVENT_WALL_HIT = 1024;

const NODE_KINDS = ['tree', 'rock', 'bush', 'grass'];

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Does the segment a->b pass within `r` of point p? Used for walls blocking a wolf. */
function segmentNear(ax, ay, bx, by, px, py, r) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return distance(px, py, ax + dx * t, ay + dy * t) < r;
}

export function createWorld(random) {
  const player = {
    x: WORLD.width / 2,
    y: WORLD.height / 2,
    facing: -Math.PI / 2,
    hp: VITALS.maxHealth,
    hunger: VITALS.maxHunger,
    swingTimer: 0,
    swingTarget: null,
    invuln: 0,
    torch: false,
    moving: false,
    sprinting: false,
    walkPhase: 0,
  };
  const state = {
    player,
    nodes: [],
    decor: [],
    buildings: [],
    wolves: [],
    particles: [],
    toasts: [],
    inventory: { wood: 0, stone: 0, berry: 0, fiber: 0, rawMeat: 0, cookedMeat: 0 },
    day: 1,
    time: 30,
    phase: 'day',
    raining: false,
    rainTimer: 0,
    score: 0,
    stats: { gathered: 0, built: 0, wolvesSlain: 0, daysSurvived: 0 },
    over: false,
    spawnTimer: 0,
    selectedSlot: 0,
  };

  function scatterNode(kind, minPlayerDist) {
    for (let tries = 0; tries < 24; tries += 1) {
      const x = range(random, 80, WORLD.width - 80);
      const y = range(random, 80, WORLD.height - 80);
      if (distance(x, y, GEN.pond.x, GEN.pond.y) < GEN.pond.r + 60) continue;
      if (minPlayerDist && distance(x, y, player.x, player.y) < minPlayerDist) continue;
      return { kind, x, y, hitsLeft: NODE[kind].hits, maxHits: NODE[kind].hits, shake: 0, variant: random() };
    }
    return null;
  }

  function reset() {
    player.x = WORLD.width / 2;
    player.y = WORLD.height / 2;
    player.facing = -Math.PI / 2;
    player.hp = VITALS.maxHealth;
    player.hunger = VITALS.maxHunger;
    player.swingTimer = 0;
    player.swingTarget = null;
    player.invuln = 0;
    player.torch = false;
    player.moving = false;
    player.sprinting = false;
    player.walkPhase = 0;
    state.nodes = [];
    state.decor = [];
    state.buildings = [];
    state.wolves = [];
    state.particles = [];
    state.toasts = [];
    state.inventory = { wood: 0, stone: 0, berry: 0, fiber: 0, rawMeat: 0, cookedMeat: 0 };
    state.day = 1;
    state.time = 30;
    state.phase = 'day';
    state.raining = false;
    state.rainTimer = 0;
    state.score = 0;
    state.stats = { gathered: 0, built: 0, wolvesSlain: 0, daysSurvived: 0 };
    state.over = false;
    state.spawnTimer = 0;
    state.selectedSlot = 0;
    for (let i = 0; i < GEN.trees; i += 1) {
      const node = scatterNode('tree', 120);
      if (node) state.nodes.push(node);
    }
    for (let i = 0; i < GEN.rocks; i += 1) {
      const node = scatterNode('rock', 120);
      if (node) state.nodes.push(node);
    }
    for (let i = 0; i < GEN.bushes; i += 1) {
      const node = scatterNode('bush', 120);
      if (node) state.nodes.push(node);
    }
    for (let i = 0; i < GEN.grass; i += 1) {
      const node = scatterNode('grass', 100);
      if (node) state.nodes.push(node);
    }
    for (let i = 0; i < GEN.flowers; i += 1) {
      const x = range(random, 60, WORLD.width - 60);
      const y = range(random, 60, WORLD.height - 60);
      state.decor.push({ kind: 'flower', x, y, variant: random() });
    }
    for (let i = 0; i < GEN.tufts; i += 1) {
      const x = range(random, 60, WORLD.width - 60);
      const y = range(random, 60, WORLD.height - 60);
      state.decor.push({ kind: 'tuft', x, y, variant: random() });
    }
  }

  function phaseOf(t) {
    if (t < DAY.daylight) return 'day';
    if (t < DAY.daylight + DAY.dusk) return 'dusk';
    return 'night';
  }

  function addToast(text, x, y) {
    state.toasts.push({ text, x, y, t: 0, life: 1.3 });
    if (state.toasts.length > 8) state.toasts.shift();
  }

  function addParticles(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const angle = random() * Math.PI * 2;
      const v = range(random, speed * 0.4, speed);
      state.particles.push({
        x, y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v - 30,
        t: 0,
        life: range(random, 0.35, 0.7),
        color,
        size: range(random, 2, 5),
      });
    }
    if (state.particles.length > 220) state.particles.splice(0, state.particles.length - 220);
  }

  function nearestNode(maxDist) {
    let best = null;
    let bestDist = maxDist;
    for (const node of state.nodes) {
      if (node.hitsLeft <= 0) continue;
      const d = distance(player.x, player.y, node.x, node.y);
      if (d < bestDist) {
        bestDist = d;
        best = node;
      }
    }
    return best;
  }

  function nearestWolf(maxDist) {
    let best = null;
    let bestDist = maxDist;
    for (const wolf of state.wolves) {
      const d = distance(player.x, player.y, wolf.x, wolf.y);
      if (d < bestDist) {
        bestDist = d;
        best = wolf;
      }
    }
    return best;
  }

  function nearCampfire(maxDist) {
    for (const b of state.buildings) {
      if (b.kind !== 'campfire') continue;
      if (distance(player.x, player.y, b.x, b.y) < maxDist) return b;
    }
    return null;
  }

  function nearShelter(maxDist) {
    for (const b of state.buildings) {
      if (b.kind !== 'shelter') continue;
      if (distance(player.x, player.y, b.x, b.y) < maxDist) return b;
    }
    return null;
  }

  function damagePlayer(amount) {
    if (player.invuln > 0 || state.over) return false;
    player.hp -= amount;
    player.invuln = PLAYER.invulnerable;
    addParticles(player.x, player.y, '#d94f3d', 10, 120);
    if (player.hp <= 0) {
      player.hp = 0;
      state.over = true;
    }
    return true;
  }

  function swingAxe() {
    if (player.swingTimer > 0) return 0;
    player.swingTimer = PLAYER.swingCooldown;
    const wolf = nearestWolf(PLAYER.reach + 12);
    if (wolf) {
      player.facing = Math.atan2(wolf.y - player.y, wolf.x - player.x);
      player.swingTarget = { x: wolf.x, y: wolf.y };
      wolf.hp -= PLAYER.axeDamage;
      wolf.x += Math.cos(player.facing) * 14;
      wolf.y += Math.sin(player.facing) * 14;
      addParticles(wolf.x, wolf.y, '#d94f3d', 8, 140);
      if (wolf.hp <= 0) {
        wolf.dead = true;
        state.inventory.rawMeat += WOLF.meatDrop;
        state.score += SCORE.wolf;
        state.stats.wolvesSlain += 1;
        addToast(`+${WOLF.meatDrop} Raw Meat`, wolf.x, wolf.y - 20);
        addToast(`+${SCORE.wolf}`, wolf.x, wolf.y - 40);
        return EVENT_WOLF_DOWN;
      }
      return EVENT_GATHER;
    }
    const node = nearestNode(PLAYER.reach);
    if (!node) {
      player.swingTarget = {
        x: player.x + Math.cos(player.facing) * 40,
        y: player.y + Math.sin(player.facing) * 40,
      };
      return 0;
    }
    player.facing = Math.atan2(node.y - player.y, node.x - player.x);
    player.swingTarget = { x: node.x, y: node.y };
    node.hitsLeft -= 1;
    node.shake = 0.18;
    const def = NODE[node.kind];
    const colors = { tree: '#8a6a44', rock: '#9a9aa2', bush: '#c94f6d', grass: '#b8c25a' };
    addParticles(node.x, node.y, colors[node.kind] || '#ffffff', 7, 110);
    state.inventory[def.give] += 1;
    state.score += SCORE.gather;
    state.stats.gathered += 1;
    addToast(`+1 ${def.label}`, node.x, node.y - 26);
    if (node.hitsLeft <= 0 && node.kind !== 'bush') {
      // Felled for good; dawn grows new ones elsewhere.
      node.gone = true;
    }
    return EVENT_GATHER;
  }

  function tryBuild(kind, x, y) {
    const def = BUILD[kind];
    if (!def) return 0;
    for (const item of Object.keys(def.cost)) {
      if ((state.inventory[item] || 0) < def.cost[item]) return 0;
    }
    if (kind === 'torch') {
      if (player.torch) return 0;
      for (const item of Object.keys(def.cost)) state.inventory[item] -= def.cost[item];
      player.torch = true;
      state.score += SCORE.build;
      state.stats.built += 1;
      addToast('Torch lit', player.x, player.y - 30);
      return EVENT_BUILD;
    }
    // Keep buildings out of the pond and off each other.
    if (distance(x, y, GEN.pond.x, GEN.pond.y) < GEN.pond.r + 30) return 0;
    for (const b of state.buildings) {
      if (distance(x, y, b.x, b.y) < 52) return 0;
    }
    for (const item of Object.keys(def.cost)) state.inventory[item] -= def.cost[item];
    state.buildings.push({ kind, x, y, hp: def.health || 0 });
    state.score += SCORE.build;
    state.stats.built += 1;
    addToast(`${def.name} built  +${SCORE.build}`, x, y - 30);
    addParticles(x, y, '#c9a86a', 10, 90);
    return EVENT_BUILD;
  }

  function tryEat() {
    const slot = SLOTS[state.selectedSlot];
    const food = FOOD[slot];
    if (!food || (state.inventory[slot] || 0) <= 0) return 0;
    state.inventory[slot] -= 1;
    player.hunger = Math.min(VITALS.maxHunger, player.hunger + food.hunger);
    player.hp = Math.min(VITALS.maxHealth, Math.max(0, player.hp + food.health));
    addToast(slot === 'berry' ? 'Berry  +18' : slot === 'rawMeat' ? 'Raw meat  +12 / -4' : 'Cooked meat  +45', player.x, player.y - 30);
    if (player.hp <= 0) state.over = true;
    return EVENT_EAT;
  }

  function tryCook() {
    if (!nearCampfire(240) || (state.inventory.rawMeat || 0) <= 0) return 0;
    state.inventory.rawMeat -= 1;
    state.inventory.cookedMeat += 1;
    addToast('Cooked Meat  +1', player.x, player.y - 30);
    return EVENT_COOK;
  }

  function spawnWolf() {
    // At a map edge, away from any campfire light.
    for (let tries = 0; tries < 12; tries += 1) {
      const edge = Math.floor(random() * 4);
      let x;
      let y;
      if (edge === 0) { x = range(random, 60, WORLD.width - 60); y = 60; }
      else if (edge === 1) { x = range(random, 60, WORLD.width - 60); y = WORLD.height - 60; }
      else if (edge === 2) { x = 60; y = range(random, 60, WORLD.height - 60); }
      else { x = WORLD.width - 60; y = range(random, 60, WORLD.height - 60); }
      let lit = false;
      for (const b of state.buildings) {
        if (b.kind === 'campfire' && distance(x, y, b.x, b.y) < WOLF.fireKeepOut + 40) lit = true;
      }
      if (lit) continue;
      state.wolves.push({
        x, y, hp: WOLF.health, state: 'stalk', stateT: range(random, 0.5, 1.5),
        biteCd: 0, wallCd: 0, angle: 0, lx: 0, ly: 0, growled: false, dead: false,
      });
      return true;
    }
    return false;
  }

  function pushOutOfPond(body, radius) {
    const d = distance(body.x, body.y, GEN.pond.x, GEN.pond.y);
    const min = GEN.pond.r + radius;
    if (d < min && d > 0.01) {
      const push = (min - d) / d;
      body.x += (body.x - GEN.pond.x) * push;
      body.y += (body.y - GEN.pond.y) * push;
    }
  }

  function stepWolves(dt) {
    const desired = Math.min(1 + state.day, 6);
    if (state.phase === 'night') {
      state.spawnTimer -= dt;
      const alive = state.wolves.filter((w) => !w.dead).length;
      if (alive < desired && state.spawnTimer <= 0) {
        if (spawnWolf()) state.spawnTimer = 1.5;
        else state.spawnTimer = 1;
      }
    }
    for (const wolf of state.wolves) {
      if (wolf.dead) continue;
      if (wolf.biteCd > 0) wolf.biteCd -= dt;
      if (wolf.wallCd > 0) wolf.wallCd -= dt;
      const dist = distance(wolf.x, wolf.y, player.x, player.y);
      if (state.phase !== 'night') {
        // Dawn: surviving wolves retreat off the map.
        wolf.state = 'retreat';
      }
      if (wolf.state === 'retreat') {
        const tx = wolf.x < WORLD.width / 2 ? -80 : WORLD.width + 80;
        const ty = wolf.y < WORLD.height / 2 ? -80 : WORLD.height + 80;
        const angle = Math.atan2(ty - wolf.y, tx - wolf.x);
        wolf.x += Math.cos(angle) * WOLF.stalkSpeed * 1.4 * dt;
        wolf.y += Math.sin(angle) * WOLF.stalkSpeed * 1.4 * dt;
        wolf.angle = angle;
        if (wolf.x < -60 || wolf.x > WORLD.width + 60 || wolf.y < -60 || wolf.y > WORLD.height + 60) wolf.dead = true;
        continue;
      }
      // A wall between wolf and player gets attacked instead of walked around.
      let blockingWall = null;
      for (const b of state.buildings) {
        if (b.kind !== 'wall' || b.hp <= 0) continue;
        if (segmentNear(wolf.x, wolf.y, player.x, player.y, b.x, b.y, 30) && distance(wolf.x, wolf.y, b.x, b.y) < 52) {
          blockingWall = b;
          break;
        }
      }
      if (blockingWall) {
        if (wolf.wallCd <= 0) {
          blockingWall.hp -= WOLF.wallDamage;
          wolf.wallCd = WOLF.wallAttackCooldown;
          addParticles(blockingWall.x, blockingWall.y, '#8a6a44', 5, 80);
          if (blockingWall.hp <= 0) {
            blockingWall.gone = true;
            addToast('Wall broken', blockingWall.x, blockingWall.y - 20);
          }
          wolf.state = 'stalk';
          wolf.stateT = 0.5;
        }
        continue;
      }
      if (wolf.state === 'stalk') {
        const angle = Math.atan2(player.y - wolf.y, player.x - wolf.x);
        wolf.angle = angle;
        wolf.x += Math.cos(angle) * WOLF.stalkSpeed * dt;
        wolf.y += Math.sin(angle) * WOLF.stalkSpeed * dt;
        wolf.stateT -= dt;
        if (dist < WOLF.stalkRange && wolf.stateT <= 0 && wolf.biteCd <= 0) {
          wolf.state = 'telegraph';
          wolf.stateT = WOLF.telegraph;
          if (!wolf.growled) {
            wolf.growled = true;
            wolf.growl = true;
          }
        }
      } else if (wolf.state === 'telegraph') {
        wolf.stateT -= dt;
        // Creep closer while telegraphing the lunge.
        const angle = Math.atan2(player.y - wolf.y, player.x - wolf.x);
        wolf.angle = angle;
        wolf.x += Math.cos(angle) * 30 * dt;
        wolf.y += Math.sin(angle) * 30 * dt;
        if (wolf.stateT <= 0) {
          wolf.state = 'lunge';
          wolf.stateT = 0.45;
          wolf.lx = player.x;
          wolf.ly = player.y;
        }
      } else if (wolf.state === 'lunge') {
        const angle = Math.atan2(wolf.ly - wolf.y, wolf.lx - wolf.x);
        wolf.angle = angle;
        wolf.x += Math.cos(angle) * WOLF.lungeSpeed * dt;
        wolf.y += Math.sin(angle) * WOLF.lungeSpeed * dt;
        wolf.stateT -= dt;
        if (distance(wolf.x, wolf.y, player.x, player.y) < PLAYER.radius + 18) {
          if (damagePlayer(WOLF.bite)) wolf.biteCd = WOLF.biteCooldown;
          wolf.state = 'stalk';
          wolf.stateT = range(random, 0.8, 1.6);
        } else if (wolf.stateT <= 0) {
          wolf.state = 'stalk';
          wolf.stateT = range(random, 0.8, 1.6);
        }
      }
      // Campfire light is a wall wolves will not cross.
      for (const b of state.buildings) {
        if (b.kind !== 'campfire') continue;
        const d = distance(wolf.x, wolf.y, b.x, b.y);
        if (d < WOLF.fireKeepOut && d > 0.01) {
          const push = (WOLF.fireKeepOut - d) / d;
          wolf.x += (wolf.x - b.x) * push;
          wolf.y += (wolf.y - b.y) * push;
        }
      }
      pushOutOfPond(wolf, 14);
    }
    // Sweep the dead and the broken.
    state.wolves = state.wolves.filter((w) => !w.dead);
    state.buildings = state.buildings.filter((b) => !b.gone);
  }

  function dawnRegrow() {
    for (let i = 0; i < GEN.regrow.trees; i += 1) {
      const node = scatterNode('tree', 0);
      if (node) state.nodes.push(node);
    }
    for (let i = 0; i < GEN.regrow.rocks; i += 1) {
      const node = scatterNode('rock', 0);
      if (node) state.nodes.push(node);
    }
    for (let i = 0; i < GEN.regrow.bushes; i += 1) {
      const node = scatterNode('bush', 0);
      if (node) state.nodes.push(node);
    }
    // Berry bushes fruit again at dawn.
    for (const node of state.nodes) {
      if (node.kind === 'bush' && node.hitsLeft <= 0) {
        node.hitsLeft = NODE.bush.hits;
        node.gone = false;
      }
    }
    state.nodes = state.nodes.filter((n) => !n.gone);
  }

  /**
   * One fixed step. `controls` is { dx, dy, sprint, swing, buildIndex, place,
   * eat, cook, hotbar } — one-shot fields are true for a single step only.
   * With `harmless` set (the title screen's backdrop) the clock runs but
   * nothing hunts, hungers or dies.
   */
  function step(dt, controls, harmless) {
    let events = 0;
    const prevPhase = state.phase;
    state.time += dt;
    if (state.time >= DAY.length) {
      state.time -= DAY.length;
      state.day += 1;
      state.stats.daysSurvived = state.day - 1;
      state.score += SCORE.day;
      events |= EVENT_DAY;
      if (!harmless) dawnRegrow();
      if (!harmless && state.day >= 2 && random() < WEATHER.chance) {
        state.raining = true;
        state.rainTimer = range(random, WEATHER.minSeconds, WEATHER.maxSeconds);
        addToast('Rain moves in', player.x, player.y - 40);
      }
    }
    state.phase = phaseOf(state.time);
    if (prevPhase !== 'night' && state.phase === 'night') events |= EVENT_NIGHT;
    if (state.raining) {
      state.rainTimer -= dt;
      if (state.rainTimer <= 0) state.raining = false;
    }
    if (state.time < 0.5 && prevPhase === 'night') {
      // Dawn already handled by the day rollover above.
    }

    for (const toast of state.toasts) toast.t += dt;
    state.toasts = state.toasts.filter((t) => t.t < t.life);
    for (const p of state.particles) {
      p.t += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 260 * dt;
    }
    state.particles = state.particles.filter((p) => p.t < p.life);
    for (const node of state.nodes) {
      if (node.shake > 0) node.shake -= dt;
    }

    if (harmless) return events;
    if (state.over) return events;

    // Movement.
    const speed = controls.sprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
    const moving = controls.dx !== 0 || controls.dy !== 0;
    player.moving = moving;
    player.sprinting = moving && controls.sprint;
    if (moving) {
      player.x += controls.dx * speed * dt;
      player.y += controls.dy * speed * dt;
      player.facing = Math.atan2(controls.dy, controls.dx);
      player.walkPhase += dt * (controls.sprint ? 13 : 9);
    }
    player.x = Math.max(24, Math.min(WORLD.width - 24, player.x));
    player.y = Math.max(24, Math.min(WORLD.height - 24, player.y));
    pushOutOfPond(player, PLAYER.radius);
    // Walls block the player (approximated as circles).
    for (const b of state.buildings) {
      if (b.kind !== 'wall') continue;
      const d = distance(player.x, player.y, b.x, b.y);
      const min = 22 + PLAYER.radius;
      if (d < min && d > 0.01) {
        const push = (min - d) / d;
        player.x += (player.x - b.x) * push;
        player.y += (player.y - b.y) * push;
      }
    }

    if (player.swingTimer > 0) player.swingTimer -= dt;
    if (player.invuln > 0) player.invuln -= dt;
    if (controls.swing) events |= swingAxe();
    if (controls.hotbar >= 0 && controls.hotbar < SLOTS.length) state.selectedSlot = controls.hotbar;
    if (controls.buildIndex >= 0 && controls.buildIndex < BUILD_ORDER.length) {
      const kind = BUILD_ORDER[controls.buildIndex];
      if (controls.place) events |= tryBuild(kind, controls.place.x, controls.place.y);
      else events |= tryBuild(kind, player.x + Math.cos(player.facing) * 70, player.y + Math.sin(player.facing) * 70);
    }
    if (controls.eat) events |= tryEat();
    if (controls.cook) events |= tryCook();

    // Hunger and health.
    const drain = VITALS.hungerDrain * (player.sprinting ? VITALS.sprintHunger : 1) * dt;
    player.hunger = Math.max(0, player.hunger - drain);
    if (player.hunger <= 0) {
      player.hp -= VITALS.starveDamage * dt;
      if (player.hp <= 0) {
        player.hp = 0;
        state.over = true;
        events |= EVENT_OVER;
        return events;
      }
    } else if (player.hunger > VITALS.fedAbove) {
      const warm = nearCampfire(230) || nearShelter(150);
      player.hp = Math.min(VITALS.maxHealth, player.hp + (warm ? VITALS.warmRegen : VITALS.fedRegen) * dt);
    }

    stepWolves(dt);
    for (const wolf of state.wolves) {
      if (wolf.growl) {
        wolf.growl = false;
        events |= EVENT_HOWL;
      }
    }
    if (state.over) events |= EVENT_OVER;
    return events;
  }

  reset();
  return {
    state,
    reset,
    step,
    phaseOf,
    damagePlayer,
    /** Build at a spot, paying the real cost: the screenshot scenes use it. */
    buildAt(kind, x, y) {
      return tryBuild(kind, x, y);
    },
    /** Spawn one wolf at a spot: the night screenshot uses it. */
    spawnWolfAt(x, y) {
      state.wolves.push({
        x, y, hp: WOLF.health, state: 'stalk', stateT: 1,
        biteCd: 0, wallCd: 0, angle: 0, lx: 0, ly: 0, growled: false, dead: false,
      });
    },
    /** Set the clock: the screenshot scenes use it. */
    setTime(day, t) {
      state.day = day;
      state.time = t;
      state.phase = phaseOf(t);
      state.stats.daysSurvived = day - 1;
    },
    /** Set vitals directly: the night screenshot uses it. */
    setVitals(hp, hunger) {
      player.hp = hp;
      player.hunger = hunger;
    },
    /** Grant resources directly: only the screenshot scenes use it, so the
     * staging can build the camp without playing ten minutes of gathering. */
    grant(resources) {
      for (const key of Object.keys(resources)) {
        state.inventory[key] = (state.inventory[key] || 0) + resources[key];
      }
    },
  };
}

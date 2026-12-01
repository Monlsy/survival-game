// The screenshot scenes behind ?shot=1-day-gather|2-dusk-campfire|3-night-wolves|
// 4-game-over. Each one drives the real rules forward from a fresh world with
// the fixed seed, steered by a scripted autopilot, so the frame is what a real
// game looks like and the same seed always gives the same frame. Nothing here
// waits on randomness or real time: every step is a fixed simulation step.

import { BUILD_ORDER, PLAYER, STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';

/** Steer toward a point: the controls for one fixed step. */
function steer(from, to, sprint) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  if (len < 1) return { dx: 0, dy: 0, sprint: false };
  return { dx: dx / len, dy: dy / len, sprint: !!sprint };
}

function blankControls() {
  return { dx: 0, dy: 0, sprint: false, swing: false, buildIndex: -1, place: null, eat: false, cook: false, hotbar: -1 };
}

/**
 * Walk to the nearest node of `kind` and use the axe on it until it is spent
 * (or `hits` swings are done). Returns false if no such node is left.
 */
function gatherKind(world, kind, hits) {
  const state = world.state;
  let done = 0;
  for (let step = 0; step < 60 * 120 && done < hits; step += 1) {
    let target = null;
    let best = Infinity;
    for (const node of state.nodes) {
      if (node.kind !== kind || node.hitsLeft <= 0 || node.gone) continue;
      const d = Math.hypot(node.x - state.player.x, node.y - state.player.y);
      if (d < best) {
        best = d;
        target = node;
      }
    }
    if (!target) return false;
    // Swing only when the target is the nearest node in reach: the axe hits
    // whatever is closest, so walk onto the target instead of hitting a
    // nearer rock while aiming at a bush.
    let nearest = null;
    let nearestDist = Infinity;
    for (const node of state.nodes) {
      if (node.hitsLeft <= 0 || node.gone) continue;
      const d = Math.hypot(node.x - state.player.x, node.y - state.player.y);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = node;
      }
    }
    const controls = blankControls();
    if (nearest === target && nearestDist <= PLAYER.reach && state.player.swingTimer <= 0) {
      controls.swing = true;
      done += 1;
    } else {
      const s = steer(state.player, target, false);
      controls.dx = s.dx;
      controls.dy = s.dy;
    }
    world.step(STEP, controls, false);
    if (state.over) return false;
  }
  return done >= hits;
}

/** Build the camp: a campfire, two walls and a lean-to, plus a lit torch. */
function buildCamp(world) {
  const p = world.state.player;
  world.grant({ wood: 40, stone: 12, fiber: 8 });
  world.buildAt('campfire', p.x + 70, p.y + 10);
  settle(world, 20);
  world.buildAt('wall', p.x - 60, p.y - 70);
  settle(world, 20);
  world.buildAt('wall', p.x - 60, p.y + 80);
  settle(world, 20);
  world.buildAt('shelter', p.x - 150, p.y - 10);
  settle(world, 20);
  world.buildAt('torch', p.x, p.y);
  settle(world, 20);
  world.grant({ wood: 6, stone: 4, berry: 3, fiber: 2, rawMeat: 1 });
  world.state.selectedSlot = 0;
  // Stand by the fire.
  p.x += 10;
  p.y += 30;
  p.facing = Math.atan2(10, 70);
}

/** Run a few quiet steps so staged toasts age apart instead of stacking. */
function settle(world, steps) {
  for (let i = 0; i < steps; i += 1) world.step(STEP, blankControls(), false);
}

/**
 * Set `world` to the named scene and return the screen to draw over it and
 * the best score to show. Any unknown name is the day-gather scene.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === '2-dusk-campfire') {
    world.setTime(1, 96);
    buildCamp(world);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === '3-night-wolves') {
    // Build the camp in daylight first, so no wolf wanders in during staging.
    buildCamp(world);
    world.setTime(1, 120);
    const p = world.state.player;
    world.spawnWolfAt(p.x + 190, p.y - 95);
    world.spawnWolfAt(p.x - 260, p.y + 110);
    world.spawnWolfAt(p.x + 150, p.y + 240);
    const lunger = world.state.wolves[0];
    lunger.state = 'lunge';
    lunger.stateT = 0.3;
    lunger.lx = p.x;
    lunger.ly = p.y;
    lunger.angle = Math.atan2(p.y - lunger.y, p.x - lunger.x);
    world.setVitals(64, 41);
    world.state.selectedSlot = 0;
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === '4-game-over') {
    world.setTime(2, 30);
    // A day of real gathering first, so the end screen has a score and stats.
    gatherKind(world, 'tree', 3);
    gatherKind(world, 'bush', 3);
    gatherKind(world, 'rock', 3);
    world.setTime(2, 110);
    // An idle player, left to the night, until the wolves finish the job.
    for (let step = 0; step < 60 * 400; step += 1) {
      world.step(STEP, blankControls(), false);
      if (world.state.over) break;
    }
    // If the wolves somehow spared them, the night itself finishes it.
    while (!world.state.over) {
      world.damagePlayer(12);
      for (let i = 0; i < 60; i += 1) world.step(STEP, blankControls(), false);
    }
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  // 1-day-gather (the cover): midday, chop a tree, pick a bush, mine a rock,
  // then wind up a swing on the next tree as the frame is taken. The clock is
  // held at midday between gathers so the cover stays in daylight.
  world.setTime(1, 45);
  gatherKind(world, 'tree', 3);
  world.setTime(1, 45);
  gatherKind(world, 'bush', 3);
  world.setTime(1, 45);
  gatherKind(world, 'rock', 3);
  world.setTime(1, 45);
  const state = world.state;
  for (let step = 0; step < 60 * 60; step += 1) {
    let target = null;
    let best = Infinity;
    for (const node of state.nodes) {
      if (node.kind !== 'tree' || node.hitsLeft <= 0 || node.gone) continue;
      const d = Math.hypot(node.x - state.player.x, node.y - state.player.y);
      if (d < best) {
        best = d;
        target = node;
      }
    }
    if (!target) break;
    const controls = blankControls();
    if (best > PLAYER.reach * 0.85) {
      const s = steer(state.player, target, false);
      controls.dx = s.dx;
      controls.dy = s.dy;
      world.step(STEP, controls, false);
    } else {
      controls.swing = true;
      world.step(STEP, controls, false);
      // Let the swing travel halfway: the frame catches the axe mid-arc.
      for (let i = 0; i < 13; i += 1) world.step(STEP, blankControls(), false);
      break;
    }
    if (state.over) break;
  }
  return { screen: SCREEN_PLAY, best: 0 };
}

// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play,
// paused and game over.
//
// ?seed=N fixes the world. ?shot=1-day-gather|2-dusk-campfire|3-night-wolves|
// 4-game-over (with &seed=N) stages that scene instead of running the loop,
// paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, BUILD_ORDER, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_BUILD,
  EVENT_COOK,
  EVENT_DAY,
  EVENT_EAT,
  EVENT_GATHER,
  EVENT_HIT,
  EVENT_HOWL,
  EVENT_NIGHT,
  EVENT_OVER,
  EVENT_WALL_HIT,
  EVENT_WOLF_DOWN,
  createWorld,
} from './world.js';
import {
  ACTION_BUILD_MENU,
  ACTION_CONFIRM,
  ACTION_COOK,
  ACTION_EAT,
  ACTION_MUTE,
  ACTION_PAUSE,
  ACTION_RESTART,
  ACTION_SWING,
  createInput,
} from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, { buildOpen: false, buildSelected: -1, muted: false });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const audio = createAudio();
  input.setToWorld((x, y) => renderer.toWorld(x, y));
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let buildOpen = false;
  let buildSelected = -1;
  let muted = false;
  let nearFire = false;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    buildOpen = false;
    buildSelected = -1;
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Gather by day, build before dark.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`The night took you. Score ${world.state.score}. Best ${best}.`);
  }

  function playEvents(events) {
    if (events & EVENT_GATHER) audio.chop();
    if (events & EVENT_BUILD) audio.craft();
    if (events & EVENT_HIT) audio.hurt();
    if (events & EVENT_WOLF_DOWN) audio.wolfDown();
    if (events & EVENT_EAT) audio.eat();
    if (events & EVENT_COOK) audio.pickup();
    if (events & EVENT_DAY) audio.dayJingle();
    if (events & EVENT_NIGHT) audio.howl();
    if (events & EVENT_HOWL) audio.growl();
    if (events & EVENT_WALL_HIT) audio.thud();
    if (events & EVENT_OVER) endGame();
  }

  function step(firstControls) {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { dx: 0, dy: 0, sprint: false, swing: false, buildIndex: -1, place: null, eat: false, cook: false, hotbar: -1 }, true);
      return;
    }
    const events = world.step(STEP, firstControls, false);
    playEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;

    const actions = input.takeActions();
    const hotbar = input.takeHotbar();
    const buildPick = input.takeBuildSelect();
    const mouse = input.mouse();
    const dir = input.direction();

    if (actions & (ACTION_CONFIRM | ACTION_SWING)) audio.unlock();
    if (actions & ACTION_MUTE) {
      muted = audio.toggleMute();
    }
    if (actions & ACTION_CONFIRM || ((actions & ACTION_SWING) && (screen === SCREEN_TITLE || screen === SCREEN_OVER))) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_OVER || screen === SCREEN_PLAY)) startGame();
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (actions & ACTION_BUILD_MENU && screen === SCREEN_PLAY) {
      buildOpen = !buildOpen;
      if (!buildOpen) buildSelected = -1;
    }
    if (buildOpen && buildPick >= 0 && buildPick < BUILD_ORDER.length) buildSelected = buildPick;
    if (screen === SCREEN_PLAY && hotbar >= 0) world.state.selectedSlot = hotbar;

    // Fire crackle while a campfire burns nearby.
    nearFire = false;
    for (const b of world.state.buildings) {
      if (b.kind === 'campfire' && Math.hypot(world.state.player.x - b.x, world.state.player.y - b.y) < 260) nearFire = true;
    }
    if (nearFire) audio.startCrackle();
    else audio.stopCrackle();

    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      let first = true;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        const controls = {
          dx: dir.x,
          dy: dir.y,
          sprint: input.sprinting(),
          swing: false,
          buildIndex: -1,
          place: null,
          eat: false,
          cook: false,
          hotbar: -1,
        };
        if (first) {
          first = false;
          if (screen === SCREEN_PLAY) {
            if (buildOpen && buildSelected >= 0 && (actions & ACTION_SWING)) {
              controls.buildIndex = buildSelected;
              // Buildings go near the player, however far the click lands.
              const px = world.state.player.x;
              const py = world.state.player.y;
              const d = Math.hypot(mouse.x - px, mouse.y - py) || 1;
              const cl = Math.min(d, 150) / d;
              controls.place = { x: px + (mouse.x - px) * cl, y: py + (mouse.y - py) * cl };
            } else if (actions & ACTION_SWING) {
              controls.swing = true;
            }
            if (actions & ACTION_EAT) controls.eat = true;
            if (actions & ACTION_COOK) controls.cook = true;
            if (hotbar >= 0) controls.hotbar = hotbar;
          }
        }
        step(controls);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, { buildOpen, buildSelected, muted });
  }

  // Leaving the tab pauses a running game rather than letting wolves hunt unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberwild. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

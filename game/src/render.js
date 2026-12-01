// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 window looks through a camera that follows the player over the
// 2200x1500 world. All art is vector paths on canvas: no image assets, no
// network, no web fonts, no emoji in canvas text — icons are drawn as paths.
// Day and night are real light: at night a darkness layer is punched through
// wherever a campfire, a torch or the player stands.

import { BUILD, BUILD_ORDER, DAY, FONT, PALETTE, SLOTS, SLOT_LABEL, VIEW, WOLF, WORLD } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** Stars above the night world: fixed positions, so every night looks the same. */
const STARS = [];
{
  let s = 1234567;
  const rand = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
  for (let i = 0; i < 90; i += 1) {
    STARS.push({ x: rand() * WORLD.width, y: rand() * WORLD.height * 0.7, r: rand() * 1.6 + 0.6, tw: rand() * Math.PI * 2 });
  }
}

const PANEL = { width: 640, line: 32 };

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0, dpr: 1 };
  const light = document.createElement('canvas');
  const lightCtx = light.getContext('2d');
  const camera = { x: 0, y: 0 };
  let hurtFlash = 0;
  let lastHp = 100;
  let firstDraw = true;
  let flicker = 0;

  const fonts = new Map();
  function font(size, weight) {
    const key = `${weight || ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? `${weight} ` : ''}${size}px ${FONT}`);
    return fonts.get(key);
  }
  function text(value, x, y, size, color, align, weight) {
    context.font = font(size, weight);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    view.dpr = ratio;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
    view.x = (canvas.width - VIEW.width * view.scale) / 2;
    view.y = (canvas.height - VIEW.height * view.scale) / 2;
    light.width = Math.round(VIEW.width);
    light.height = Math.round(VIEW.height);
  }

  // ---- small vector icons (no emoji) ----

  function drawHeart(x, y, size, color) {
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(x, y + size * 0.35);
    context.bezierCurveTo(x - size * 0.55, y - size * 0.25, x - size * 0.28, y - size * 0.62, x, y - size * 0.18);
    context.bezierCurveTo(x + size * 0.28, y - size * 0.62, x + size * 0.55, y - size * 0.25, x, y + size * 0.35);
    context.fill();
  }

  function drawDrumstick(x, y, size, color) {
    context.fillStyle = color;
    context.beginPath();
    context.ellipse(x, y, size * 0.42, size * 0.3, -0.6, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#e8dcc0';
    context.lineWidth = size * 0.12;
    context.beginPath();
    context.moveTo(x + size * 0.3, y + size * 0.2);
    context.lineTo(x + size * 0.62, y + size * 0.52);
    context.stroke();
    context.fillStyle = '#f2ead8';
    context.beginPath();
    context.arc(x + size * 0.66, y + size * 0.56, size * 0.11, 0, Math.PI * 2);
    context.fill();
  }

  function drawLogIcon(x, y, size, color) {
    context.fillStyle = color;
    context.beginPath();
    context.ellipse(x, y, size * 0.42, size * 0.26, -0.5, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#c9a86a';
    context.beginPath();
    context.ellipse(x + size * 0.3, y - size * 0.18, size * 0.2, size * 0.13, -0.5, 0, Math.PI * 2);
    context.fill();
  }

  function drawRockIcon(x, y, size, color) {
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(x - size * 0.4, y + size * 0.25);
    context.lineTo(x - size * 0.28, y - size * 0.28);
    context.lineTo(x + size * 0.18, y - size * 0.34);
    context.lineTo(x + size * 0.42, y + size * 0.1);
    context.lineTo(x + size * 0.2, y + size * 0.3);
    context.closePath();
    context.fill();
  }

  function drawBerryIcon(x, y, size, color) {
    context.fillStyle = color;
    for (const [dx, dy] of [[-0.2, -0.12], [0.18, -0.14], [0, 0.2]]) {
      context.beginPath();
      context.arc(x + dx * size, y + dy * size, size * 0.2, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawFiberIcon(x, y, size, color) {
    context.strokeStyle = color;
    context.lineWidth = size * 0.09;
    context.lineCap = 'round';
    for (const [dx, bend] of [[-0.25, -0.3], [0, -0.38], [0.25, -0.3]]) {
      context.beginPath();
      context.moveTo(x + dx * size, y + size * 0.3);
      context.quadraticCurveTo(x + dx * size + bend * size, y, x + dx * size + bend * size * 1.6, y - size * 0.32);
      context.stroke();
    }
  }

  function drawMeatIcon(x, y, size, color, cooked) {
    drawDrumstick(x, y, size, cooked ? '#a86a3c' : '#d97b7b');
  }

  function slotIcon(slot, x, y, size) {
    if (slot === 'wood') drawLogIcon(x, y, size, '#a9804f');
    else if (slot === 'stone') drawRockIcon(x, y, size, '#9a9aa2');
    else if (slot === 'berry') drawBerryIcon(x, y, size, '#c94f6d');
    else if (slot === 'fiber') drawFiberIcon(x, y, size, '#b8c25a');
    else if (slot === 'rawMeat') drawMeatIcon(x, y, size, '#d97b7b', false);
    else if (slot === 'cookedMeat') drawMeatIcon(x, y, size, '#a86a3c', true);
  }

  // ---- the world ----

  function drawGround(state) {
    context.fillStyle = PALETTE.grass;
    context.fillRect(camera.x, camera.y, VIEW.width, VIEW.height);
    // Mown patches of lighter and darker grass, fixed to the world.
    context.fillStyle = PALETTE.grassDark;
    for (let i = 0; i < 26; i += 1) {
      const px = ((i * 397) % WORLD.width) + 40;
      const py = ((i * 251) % WORLD.height) + 30;
      context.beginPath();
      context.ellipse(px, py, 90 + (i % 5) * 22, 46 + (i % 3) * 14, (i % 7) * 0.3, 0, Math.PI * 2);
      context.fill();
    }
    context.fillStyle = PALETTE.grassLight;
    for (let i = 0; i < 18; i += 1) {
      const px = ((i * 521 + 300) % WORLD.width) + 40;
      const py = ((i * 317 + 180) % WORLD.height) + 30;
      context.beginPath();
      context.ellipse(px, py, 70 + (i % 4) * 18, 38 + (i % 3) * 10, (i % 5) * 0.4, 0, Math.PI * 2);
      context.fill();
    }
    for (const d of state.decor) {
      if (d.kind === 'flower') {
        context.fillStyle = PALETTE.flower;
        context.beginPath();
        context.arc(d.x, d.y, 3.5, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = '#f2ead8';
        context.beginPath();
        context.arc(d.x - 1.5, d.y - 1.5, 1.4, 0, Math.PI * 2);
        context.fill();
      } else {
        context.strokeStyle = PALETTE.grassLight;
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(d.x - 5, d.y + 4);
        context.lineTo(d.x - 3, d.y - 5);
        context.moveTo(d.x, d.y + 4);
        context.lineTo(d.x, d.y - 7);
        context.moveTo(d.x + 5, d.y + 4);
        context.lineTo(d.x + 3, d.y - 5);
        context.stroke();
      }
    }
    // The pond.
    context.fillStyle = PALETTE.waterEdge;
    context.beginPath();
    context.arc(1650, 1080, 140, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.water;
    context.beginPath();
    context.arc(1650, 1080, 130, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(255,255,255,0.18)';
    context.lineWidth = 2;
    context.beginPath();
    context.arc(1650, 1080, 104, 0.4, 1.6);
    context.stroke();
    context.beginPath();
    context.arc(1650, 1080, 78, 3.4, 4.6);
    context.stroke();
  }

  function drawNode(node) {
    if (node.gone || node.hitsLeft <= 0) return;
    const shakeX = node.shake > 0 ? Math.sin(node.shake * 90) * 3 : 0;
    const x = node.x + shakeX;
    const y = node.y;
    if (node.kind === 'tree') {
      const pine = node.variant < 0.6;
      context.fillStyle = pine ? PALETTE.pineTrunk : PALETTE.oakTrunk;
      context.fillRect(x - 4, y - 6, 8, 26);
      if (pine) {
        context.fillStyle = PALETTE.pine;
        for (let i = 0; i < 3; i += 1) {
          const w = 46 - i * 12;
          const ty = y - 14 - i * 20;
          context.beginPath();
          context.moveTo(x - w / 2, ty);
          context.lineTo(x, ty - 26);
          context.lineTo(x + w / 2, ty);
          context.closePath();
          context.fill();
        }
      } else {
        context.fillStyle = PALETTE.oak;
        context.beginPath();
        context.arc(x - 14, y - 22, 16, 0, Math.PI * 2);
        context.arc(x + 14, y - 22, 16, 0, Math.PI * 2);
        context.arc(x, y - 36, 19, 0, Math.PI * 2);
        context.fill();
      }
      // Hits left show as notches on the trunk.
      context.fillStyle = 'rgba(0,0,0,0.35)';
      for (let i = 0; i < node.maxHits - node.hitsLeft; i += 1) {
        context.fillRect(x - 6 + i * 4, y + 8, 3, 6);
      }
    } else if (node.kind === 'rock') {
      context.fillStyle = PALETTE.rockDark;
      context.beginPath();
      context.ellipse(x + 3, y + 6, 26, 16, 0.2, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.rock;
      context.beginPath();
      context.moveTo(x - 24, y + 8);
      context.lineTo(x - 18, y - 16);
      context.lineTo(x + 4, y - 24);
      context.lineTo(x + 24, y - 6);
      context.lineTo(x + 18, y + 10);
      context.closePath();
      context.fill();
      context.fillStyle = 'rgba(255,255,255,0.25)';
      context.beginPath();
      context.moveTo(x - 14, y - 12);
      context.lineTo(x + 2, y - 20);
      context.lineTo(x + 10, y - 8);
      context.lineTo(x - 6, y - 4);
      context.closePath();
      context.fill();
    } else if (node.kind === 'bush') {
      context.fillStyle = PALETTE.bush;
      context.beginPath();
      context.arc(x - 12, y, 14, 0, Math.PI * 2);
      context.arc(x + 12, y, 14, 0, Math.PI * 2);
      context.arc(x, y - 10, 16, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.berry;
      const berries = node.hitsLeft;
      for (let i = 0; i < berries; i += 1) {
        const bx = x - 12 + i * 12;
        const by = y - 8 + (i % 2) * 10;
        context.beginPath();
        context.arc(bx, by, 4, 0, Math.PI * 2);
        context.fill();
      }
    } else if (node.kind === 'grass') {
      context.strokeStyle = PALETTE.fiber;
      context.lineWidth = 3;
      context.lineCap = 'round';
      for (const dx of [-10, -3, 4, 11]) {
        context.beginPath();
        context.moveTo(x + dx, y + 6);
        context.quadraticCurveTo(x + dx + 3, y - 8, x + dx + 8, y - 16);
        context.stroke();
      }
    }
  }

  function drawBuilding(b, time) {
    if (b.kind === 'campfire') {
      context.fillStyle = '#5a4632';
      context.beginPath();
      context.ellipse(b.x, b.y + 8, 26, 10, 0, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#7a5c38';
      context.lineWidth = 4;
      for (const a of [-0.5, 0.5]) {
        context.beginPath();
        context.moveTo(b.x - 18 * Math.cos(a), b.y + 8 - 18 * Math.sin(a) * 0.4);
        context.lineTo(b.x + 18 * Math.cos(a), b.y + 8 + 18 * Math.sin(a) * 0.4);
        context.stroke();
      }
      const fl = 1 + Math.sin(time * 9 + b.x) * 0.12;
      context.fillStyle = PALETTE.fire;
      context.beginPath();
      context.moveTo(b.x - 12, b.y + 6);
      context.quadraticCurveTo(b.x - 14, b.y - 18 * fl, b.x, b.y - 30 * fl);
      context.quadraticCurveTo(b.x + 14, b.y - 18 * fl, b.x + 12, b.y + 6);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.fireCore;
      context.beginPath();
      context.moveTo(b.x - 6, b.y + 6);
      context.quadraticCurveTo(b.x - 7, b.y - 10 * fl, b.x, b.y - 16 * fl);
      context.quadraticCurveTo(b.x + 7, b.y - 10 * fl, b.x + 6, b.y + 6);
      context.closePath();
      context.fill();
    } else if (b.kind === 'wall') {
      context.fillStyle = PALETTE.wall;
      context.fillRect(b.x - 22, b.y - 16, 44, 32);
      context.fillStyle = 'rgba(0,0,0,0.25)';
      context.fillRect(b.x - 22, b.y - 16, 44, 5);
      context.fillRect(b.x - 2, b.y - 16, 3, 32);
      context.fillStyle = '#6b4e33';
      context.fillRect(b.x - 24, b.y - 20, 48, 6);
      if (b.hp < 40) {
        context.fillStyle = '#3a2c1c';
        context.fillRect(b.x - 14, b.y - 8, 4, 16);
        context.fillRect(b.x + 6, b.y - 12, 4, 18);
      }
    } else if (b.kind === 'shelter') {
      context.fillStyle = PALETTE.shelter;
      context.beginPath();
      context.moveTo(b.x - 34, b.y + 14);
      context.lineTo(b.x - 30, b.y - 26);
      context.lineTo(b.x + 34, b.y - 8);
      context.lineTo(b.x + 34, b.y + 14);
      context.closePath();
      context.fill();
      context.strokeStyle = '#5a4026';
      context.lineWidth = 3;
      for (let i = 0; i < 4; i += 1) {
        context.beginPath();
        context.moveTo(b.x - 30 + i * 16, b.y - 22 + i * 4);
        context.lineTo(b.x - 26 + i * 16, b.y + 12);
        context.stroke();
      }
      context.fillStyle = 'rgba(0,0,0,0.3)';
      context.beginPath();
      context.moveTo(b.x - 30, b.y + 14);
      context.lineTo(b.x - 26, b.y - 20);
      context.lineTo(b.x + 30, b.y - 4);
      context.lineTo(b.x + 30, b.y + 14);
      context.closePath();
      context.fill();
    }
  }

  function drawWolf(wolf) {
    const crouch = wolf.state === 'telegraph' ? 0.75 : 1;
    const bob = wolf.state === 'lunge' ? 0 : Math.sin(wolf.stateT * 6) * 1.5;
    context.save();
    context.translate(wolf.x, wolf.y + bob);
    context.rotate(wolf.angle);
    context.scale(1, crouch);
    context.fillStyle = PALETTE.wolfDark;
    context.beginPath();
    context.ellipse(-14, 0, 20, 9, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.wolf;
    context.beginPath();
    context.ellipse(0, 0, 22, 11, 0, 0, Math.PI * 2);
    context.fill();
    // A pale rim so the silhouette reads even outside the firelight.
    context.strokeStyle = 'rgba(200, 205, 215, 0.55)';
    context.lineWidth = 1.5;
    context.beginPath();
    context.ellipse(0, 0, 22, 11, 0, 0, Math.PI * 2);
    context.stroke();
    // Head, ears, snout.
    context.beginPath();
    context.arc(20, 0, 11, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.moveTo(14, -8);
    context.lineTo(18, -17);
    context.lineTo(22, -8);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.wolfDark;
    context.beginPath();
    context.ellipse(30, 0, 7, 5, 0, 0, Math.PI * 2);
    context.fill();
    // Tail.
    context.strokeStyle = PALETTE.wolfDark;
    context.lineWidth = 5;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(-20, 0);
    context.quadraticCurveTo(-30, -4, -34, 4);
    context.stroke();
    // Eye: amber, and it glints while telegraphing a lunge.
    context.fillStyle = wolf.state === 'telegraph' ? '#ffd23e' : PALETTE.wolfEye;
    context.beginPath();
    context.arc(22, -4, wolf.state === 'telegraph' ? 3.4 : 2.2, 0, Math.PI * 2);
    context.fill();
    context.restore();
    // Telegraph: a thin red line shows the lunge is coming.
    if (wolf.state === 'telegraph') {
      context.strokeStyle = 'rgba(217, 79, 61, 0.55)';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(wolf.x, wolf.y);
      context.lineTo(wolf.lx || wolf.x, wolf.ly || wolf.y);
      context.stroke();
    }
  }

  function drawPlayer(p, time) {
    const bob = p.moving ? Math.sin(p.walkPhase) * 2.5 : Math.sin(time * 2) * 0.8;
    const swing = p.swingTimer > 0 ? 1 - p.swingTimer / 0.45 : 0;
    context.save();
    context.translate(p.x, p.y + bob * 0.4);
    if (p.invuln > 0 && Math.floor(p.invuln * 12) % 2 === 0) context.globalAlpha = 0.45;
    // Shadow.
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath();
    context.ellipse(0, 14 - bob * 0.4, 16, 6, 0, 0, Math.PI * 2);
    context.fill();
    // Cloak.
    context.fillStyle = PALETTE.player;
    context.beginPath();
    context.moveTo(0, -16);
    context.quadraticCurveTo(14, -8, 12, 12);
    context.quadraticCurveTo(0, 17, -12, 12);
    context.quadraticCurveTo(-14, -8, 0, -16);
    context.fill();
    // Hood and face.
    context.fillStyle = PALETTE.hood;
    context.beginPath();
    context.arc(0, -10, 10, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#f2d8b8';
    context.beginPath();
    context.arc(Math.cos(p.facing) * 3, -10 + Math.sin(p.facing) * 3, 5.5, 0, Math.PI * 2);
    context.fill();
    // Axe: rests on the shoulder, sweeps forward on a swing.
    const axeAngle = p.facing + (swing > 0 ? -1.2 + swing * 2.2 : 0.5);
    const hx = Math.cos(axeAngle) * 16;
    const hy = Math.sin(axeAngle) * 16 - 4;
    context.strokeStyle = '#6b4e33';
    context.lineWidth = 3.5;
    context.beginPath();
    context.moveTo(Math.cos(p.facing) * 8, -2);
    context.lineTo(hx, hy);
    context.stroke();
    context.fillStyle = '#c8ccd4';
    context.beginPath();
    context.moveTo(hx, hy);
    context.lineTo(hx + Math.cos(axeAngle + 0.9) * 11, hy + Math.sin(axeAngle + 0.9) * 11);
    context.lineTo(hx + Math.cos(axeAngle - 0.9) * 11, hy + Math.sin(axeAngle - 0.9) * 11);
    context.closePath();
    context.fill();
    // Torch glow in hand.
    if (p.torch) {
      context.fillStyle = PALETTE.fireCore;
      context.beginPath();
      context.arc(-Math.cos(p.facing) * 14, -6 - Math.sin(p.facing) * 14, 4 + Math.sin(time * 11) * 1, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      context.globalAlpha = Math.max(0, 1 - p.t / p.life);
      context.fillStyle = p.color;
      context.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    context.globalAlpha = 1;
  }

  function drawToasts(state) {
    context.textAlign = 'center';
    for (const t of state.toasts) {
      const alpha = Math.max(0, 1 - t.t / t.life);
      context.globalAlpha = alpha;
      context.font = font(17, '600');
      context.fillStyle = PALETTE.toast;
      context.fillText(t.text, t.x, t.y - t.t * 34);
    }
    context.globalAlpha = 1;
  }

  // ---- light and weather ----

  function drawLighting(state) {
    const t = state.time;
    if (state.phase === 'dusk') {
      context.fillStyle = PALETTE.dusk;
      context.fillRect(camera.x, camera.y, VIEW.width, VIEW.height);
    }
    if (state.phase !== 'night') return;
    lightCtx.setTransform(1, 0, 0, 1, 0, 0);
    lightCtx.clearRect(0, 0, VIEW.width, VIEW.height);
    lightCtx.fillStyle = PALETTE.night;
    lightCtx.fillRect(0, 0, VIEW.width, VIEW.height);
    lightCtx.globalCompositeOperation = 'destination-out';
    const holes = [];
    holes.push({ x: state.player.x, y: state.player.y, r: state.player.torch ? 170 : 120 });
    for (const b of state.buildings) {
      if (b.kind === 'campfire') holes.push({ x: b.x, y: b.y, r: BUILD.campfire.light });
    }
    for (const h of holes) {
      const g = lightCtx.createRadialGradient(h.x - camera.x, h.y - camera.y, 10, h.x - camera.x, h.y - camera.y, h.r);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.7, 'rgba(0,0,0,0.85)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lightCtx.fillStyle = g;
      lightCtx.beginPath();
      lightCtx.arc(h.x - camera.x, h.y - camera.y, h.r, 0, Math.PI * 2);
      lightCtx.fill();
    }
    lightCtx.globalCompositeOperation = 'source-over';
    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.drawImage(light, view.x, view.y, VIEW.width * view.scale, VIEW.height * view.scale);
    context.restore();
    // Stars and moon ride above the dark, inside the world.
    context.save();
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    context.translate(-camera.x, -camera.y);
    for (const s of STARS) {
      const a = 0.35 + 0.3 * Math.sin(state.time * 1.4 + s.tw);
      context.globalAlpha = a;
      context.fillStyle = '#f2ead8';
      context.beginPath();
      context.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    context.fillStyle = '#e8e2c8';
    context.beginPath();
    context.arc(camera.x + VIEW.width - 150, camera.y + 90, 26, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(180,170,140,0.5)';
    context.beginPath();
    context.arc(camera.x + VIEW.width - 158, camera.y + 84, 6, 0, Math.PI * 2);
    context.arc(camera.x + VIEW.width - 142, camera.y + 98, 4, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawRain(state) {
    if (!state.raining) return;
    context.strokeStyle = PALETTE.rain;
    context.lineWidth = 1.5;
    const offset = (state.time * 900) % 40;
    for (let i = 0; i < 60; i += 1) {
      const x = camera.x + ((i * 97 + 40) % VIEW.width);
      const y = camera.y + ((i * 61 + offset) % VIEW.height);
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x - 4, y + 14);
      context.stroke();
    }
  }

  // ---- HUD ----

  function drawBar(x, y, w, h, frac, color) {
    context.fillStyle = PALETTE.barBack;
    context.fillRect(x, y, w, h);
    context.fillStyle = color;
    context.fillRect(x + 2, y + 2, Math.max(0, (w - 4) * clamp(frac, 0, 1)), h - 4);
  }

  function drawHud(state, best, ui) {
    const p = state.player;
    // Health and hunger, top-left.
    drawHeart(30, 34, 22, PALETTE.hp);
    drawBar(46, 24, 220, 18, p.hp / 100, PALETTE.hp);
    text(`${Math.ceil(p.hp)}`, 272, 39, 16, PALETTE.text, 'left', '600');
    drawDrumstick(30, 66, 22, PALETTE.hunger);
    drawBar(46, 56, 220, 18, p.hunger / 100, PALETTE.hunger);
    text(`${Math.ceil(p.hunger)}`, 272, 71, 16, PALETTE.text, 'left', '600');
    // Day dial, top-centre: sun or moon on an arc, and the clock.
    const dayFrac = state.time / DAY.length;
    const hours = 6 + dayFrac * 24;
    const hh = Math.floor(hours) % 24;
    const mm = Math.floor((hours % 1) * 60);
    const clock = `DAY ${state.day} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    const cx = VIEW.width / 2;
    context.strokeStyle = 'rgba(242,234,216,0.5)';
    context.lineWidth = 3;
    context.beginPath();
    context.arc(cx, 52, 30, Math.PI, 0);
    context.stroke();
    const ang = Math.PI + dayFrac * Math.PI;
    const sx = cx + Math.cos(ang) * 30;
    const sy = 52 + Math.sin(ang) * 30;
    if (state.phase === 'night') {
      context.fillStyle = '#e8e2c8';
      context.beginPath();
      context.arc(sx, sy, 9, 0, Math.PI * 2);
      context.fill();
    } else {
      context.fillStyle = '#ffd23e';
      context.beginPath();
      context.arc(sx, sy, 10, 0, Math.PI * 2);
      context.fill();
    }
    text(clock, cx, 92, 19, PALETTE.text, 'center', '600');
    text(state.phase === 'night' ? 'NIGHT — wolves hunt' : state.phase === 'dusk' ? 'DUSK — light a fire' : state.raining ? 'RAIN' : 'DAYLIGHT', cx, 114, 14, PALETTE.muted, 'center');
    // Score, top-right.
    text(`SCORE ${state.score}`, VIEW.width - 24, 40, 20, PALETTE.text, 'right', '600');
    text(`BEST ${best}`, VIEW.width - 24, 64, 15, PALETTE.muted, 'right');
    if (ui.muted) text('MUTED (M)', VIEW.width - 24, 88, 14, PALETTE.muted, 'right');

    // Hotbar, bottom-centre.
    const slotSize = 56;
    const gap = 8;
    const total = SLOTS.length * slotSize + (SLOTS.length - 1) * gap;
    let hx = (VIEW.width - total) / 2;
    const hy = VIEW.height - slotSize - 16;
    for (let i = 0; i < SLOTS.length; i += 1) {
      const slot = SLOTS[i];
      const selected = state.selectedSlot === i;
      context.fillStyle = selected ? 'rgba(255,210,62,0.25)' : PALETTE.panel;
      context.fillRect(hx, hy, slotSize, slotSize);
      context.strokeStyle = selected ? '#ffd23e' : PALETTE.panelEdge;
      context.lineWidth = selected ? 3 : 1.5;
      context.strokeRect(hx, hy, slotSize, slotSize);
      slotIcon(slot, hx + slotSize / 2, hy + 22, 30);
      const count = state.inventory[slot] || 0;
      text(String(count), hx + slotSize / 2, hy + slotSize - 6, 15, count > 0 ? PALETTE.text : PALETTE.muted, 'center', '600');
      text(String(i + 1), hx + 6, hy + 14, 11, PALETTE.muted, 'left');
      hx += slotSize + gap;
    }
    text('1-6 select · Q eat · X cook at a fire', VIEW.width / 2, hy - 10, 13, PALETTE.muted, 'center');

    // Build bar, above the hotbar while B is open.
    if (ui.buildOpen) {
      const bw = 150;
      const bh = 64;
      const bTotal = BUILD_ORDER.length * bw + (BUILD_ORDER.length - 1) * gap;
      let bx = (VIEW.width - bTotal) / 2;
      const by = hy - bh - 34;
      for (let i = 0; i < BUILD_ORDER.length; i += 1) {
        const kind = BUILD_ORDER[i];
        const def = BUILD[kind];
        const afford = Object.keys(def.cost).every((item) => (state.inventory[item] || 0) >= def.cost[item]);
        const selected = ui.buildSelected === i;
        context.fillStyle = selected ? 'rgba(255,210,62,0.25)' : PALETTE.panel;
        context.fillRect(bx, by, bw, bh);
        context.strokeStyle = selected ? '#ffd23e' : PALETTE.panelEdge;
        context.lineWidth = selected ? 3 : 1.5;
        context.strokeRect(bx, by, bw, bh);
        text(`${i + 1} ${def.name}`, bx + bw / 2, by + 22, 16, afford ? PALETTE.text : PALETTE.muted, 'center', '600');
        const cost = Object.keys(def.cost).map((item) => `${def.cost[item]} ${SLOT_LABEL[item]}`).join(' + ');
        text(cost, bx + bw / 2, by + 46, 13, afford ? PALETTE.muted : '#8a6a5a', 'center');
        bx += bw + gap;
      }
      text('Click the ground to place · B closes', VIEW.width / 2, by - 10, 13, PALETTE.muted, 'center');
    }

    // Contextual prompt, bottom-left.
    let prompt = '';
    if (state.phase === 'night' && !nearFire(state)) prompt = 'Night: stay near a campfire';
    else if (state.inventory.rawMeat > 0 && nearFire(state)) prompt = 'Press X to cook meat at the fire';
    else if (state.inventory.berry > 0 && state.player.hunger < 60) prompt = 'Press Q to eat a berry';
    if (prompt) text(prompt, 24, VIEW.height - 24, 15, PALETTE.toast, 'left');

    // Low-health pulse.
    if (p.hp < 30 && p.hp > 0) {
      const pulse = 0.12 + 0.08 * Math.sin(state.time * 6);
      context.fillStyle = `rgba(217, 79, 61, ${pulse})`;
      context.fillRect(0, 0, VIEW.width, VIEW.height);
    }
    // Hurt flash.
    if (hurtFlash > 0) {
      context.fillStyle = `rgba(217, 79, 61, ${hurtFlash * 0.25})`;
      context.fillRect(0, 0, VIEW.width, VIEW.height);
    }
  }

  function nearFire(state) {
    for (const b of state.buildings) {
      if (b.kind === 'campfire' && Math.hypot(state.player.x - b.x, state.player.y - b.y) < 240) return true;
    }
    return false;
  }

  function drawPanel(title, lines, prompt, accent) {
    const height = 150 + lines.length * PANEL.line + 60;
    const x = (VIEW.width - PANEL.width) / 2;
    const y = (VIEW.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    text(title, VIEW.width / 2, y + 72, 46, accent || PALETTE.text, 'center', '700');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], VIEW.width / 2, y + 132 + i * PANEL.line, 20, PALETTE.muted, 'center');
    }
    text(prompt, VIEW.width / 2, y + height - 34, 20, '#ffd23e', 'center', '600');
  }

  /** Paint one frame: the world through the camera, then the HUD or a panel. */
  function draw(state, screen, best, ui) {
    flicker += 0.016;
    if (firstDraw) {
      // The first paint adopts the current health: no flash for a staged scene.
      firstDraw = false;
      lastHp = state.player.hp;
    } else if (state.player.hp < lastHp) hurtFlash = 1;
    lastHp = state.player.hp;
    if (hurtFlash > 0) hurtFlash = Math.max(0, hurtFlash - 0.03);

    // Camera: follow the player, or drift slowly over the world on the title.
    if (screen === SCREEN_TITLE) {
      const cx = WORLD.width / 2 + Math.sin(state.time * 0.05) * 320;
      const cy = WORLD.height / 2 + Math.cos(state.time * 0.04) * 200;
      camera.x = clamp(cx - VIEW.width / 2, 0, WORLD.width - VIEW.width);
      camera.y = clamp(cy - VIEW.height / 2, 0, WORLD.height - VIEW.height);
    } else {
      camera.x = clamp(state.player.x - VIEW.width / 2, 0, WORLD.width - VIEW.width);
      camera.y = clamp(state.player.y - VIEW.height / 2, 0, WORLD.height - VIEW.height);
    }

    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    context.save();
    context.translate(-camera.x, -camera.y);
    drawGround(state);
    for (const node of state.nodes) drawNode(node);
    for (const b of state.buildings) drawBuilding(b, state.time);
    for (const wolf of state.wolves) drawWolf(wolf);
    drawPlayer(state.player, state.time);
    drawParticles(state);
    drawToasts(state);
    drawLighting(state);
    drawRain(state);
    context.restore();

    if (screen === SCREEN_TITLE) {
      const lines = [
        'Gather by day. Build before dark. Survive the long night.',
        'WASD move · Shift sprint · E / click chop & fight · B build · Q eat · X cook',
        `Best score ${best}`,
      ];
      drawPanel('EMBERWILD', lines, 'CLICK OR PRESS ENTER', '#ff9a2e');
      return;
    }
    drawHud(state, best, ui || { buildOpen: false, buildSelected: -1, muted: false });
    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The wolves will wait. The hunger will not.'], 'Press P to keep going');
    } else if (screen === SCREEN_OVER) {
      const lines = [
        `You survived ${state.stats.daysSurvived} day${state.stats.daysSurvived === 1 ? '' : 's'}  ·  Score ${state.score}`,
        `Gathered ${state.stats.gathered}  ·  Built ${state.stats.built}  ·  Wolves slain ${state.stats.wolvesSlain}`,
        `Best score ${best}`,
      ];
      drawPanel('THE NIGHT TOOK YOU', lines, 'Press R to try again', '#d94f3d');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return {
    draw,
    /** Map a screen pixel to world coordinates (for mouse input). */
    toWorld(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      const px = (clientX - rect.left) * (canvas.width / rect.width);
      const py = (clientY - rect.top) * (canvas.height / rect.height);
      return {
        x: camera.x + (px - view.x) / view.scale,
        y: camera.y + (py - view.y) / view.scale,
      };
    },
  };
}

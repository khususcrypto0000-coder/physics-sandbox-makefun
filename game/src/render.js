// render.js — everything the player sees: sky, hills, ground, bodies with
// material texture, springs and ropes, particles and the spawn ghost.
// Pure canvas 2D, no images, no network.

import { anchorWorld } from './physics.js';

// Impact particles and blast rings live here, owned by the renderer.
export function createEffects() {
  return { particles: [], rings: [] };
}

export function burst(effects, x, y, color, count, power) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = (0.3 + Math.random() * 0.7) * power;
    effects.particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - power * 0.3,
      life: 0.5 + Math.random() * 0.5,
      maxLife: 1,
      size: 2 + Math.random() * 4,
      color,
    });
  }
  if (effects.particles.length > 400) {
    effects.particles.splice(0, effects.particles.length - 400);
  }
}

export function blastRing(effects, x, y) {
  effects.rings.push({ x, y, r: 10, life: 0.45, maxLife: 0.45 });
}

export function updateEffects(effects, dt) {
  for (const p of effects.particles) {
    p.vy += 900 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  effects.particles = effects.particles.filter((p) => p.life > 0);
  for (const r of effects.rings) {
    r.r += 900 * dt;
    r.life -= dt;
  }
  effects.rings = effects.rings.filter((r) => r.life > 0);
}

function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amount));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 0xff) + amount));
  const b = Math.max(0, Math.min(255, (n & 0xff) + amount));
  return `rgb(${r},${g},${b})`;
}

function drawBackground(ctx, width, height, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#8ec9ee');
  sky.addColorStop(0.55, '#cfe8f7');
  sky.addColorStop(1, '#f6e8c8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  // Sun.
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.arc(1120, 90, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 217, 77, 0.25)';
  ctx.beginPath();
  ctx.arc(1120, 90, 62, 0, Math.PI * 2);
  ctx.fill();
  // Drifting clouds, placed from the clock so they never jump.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 340 + time * 12) % (width + 260)) - 130;
    const cy = 70 + i * 42;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 52, 18, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 34, cy + 6, 38, 14, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 36, cy + 7, 34, 13, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Distant hills.
  ctx.fillStyle = '#9db98a';
  ctx.beginPath();
  ctx.moveTo(0, 660);
  ctx.quadraticCurveTo(220, 540, 480, 640);
  ctx.quadraticCurveTo(760, 720, 1080, 610);
  ctx.quadraticCurveTo(1220, 560, 1280, 620);
  ctx.lineTo(1280, 720);
  ctx.lineTo(0, 720);
  ctx.closePath();
  ctx.fill();
}

function drawCircleBody(ctx, body) {
  ctx.beginPath();
  ctx.arc(body.x, body.y, body.r, 0, Math.PI * 2);
  ctx.fillStyle = body.color;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = shade(body.color, -50);
  ctx.stroke();
  // Gloss highlight, top-left.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.beginPath();
  ctx.arc(body.x - body.r * 0.35, body.y - body.r * 0.4, body.r * 0.32, 0, Math.PI * 2);
  ctx.fill();
  // A spoke so spin is visible, plus a hub for wheels.
  ctx.strokeStyle = shade(body.color, -70);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(body.x, body.y);
  ctx.lineTo(body.x + Math.cos(body.angle) * body.r * 0.85, body.y + Math.sin(body.angle) * body.r * 0.85);
  ctx.stroke();
  ctx.fillStyle = shade(body.color, -70);
  ctx.beginPath();
  ctx.arc(body.x, body.y, Math.max(3, body.r * 0.18), 0, Math.PI * 2);
  ctx.fill();
}

function drawBoxBody(ctx, body) {
  ctx.save();
  ctx.translate(body.x, body.y);
  ctx.rotate(body.angle);
  const hw = body.w / 2;
  const hh = body.h / 2;
  ctx.fillStyle = body.color;
  ctx.fillRect(-hw, -hh, body.w, body.h);
  ctx.lineWidth = 3;
  ctx.strokeStyle = shade(body.color, -55);
  ctx.strokeRect(-hw, -hh, body.w, body.h);
  if (body.mat === 'ground') {
    // Grass on top, dirt below.
    ctx.fillStyle = '#6da34f';
    ctx.fillRect(-hw, -hh, body.w, 12);
    ctx.fillStyle = '#4c6b34';
    for (let x = -hw + 8; x < hw; x += 18) {
      ctx.fillRect(x, -hh - 4, 3, 8);
    }
    ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
    for (let x = -hw + 14; x < hw; x += 42) {
      ctx.beginPath();
      ctx.arc(x, -hh + 34, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (body.mat === 'wood') {
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-hw + 6, 0);
    ctx.lineTo(hw - 6, 0);
    ctx.stroke();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
    ctx.fillRect(-hw + 5, -hh + 4, 3, 3);
    ctx.fillRect(hw - 8, -hh + 4, 3, 3);
    ctx.fillRect(-hw + 5, hh - 7, 3, 3);
    ctx.fillRect(hw - 8, hh - 7, 3, 3);
  } else if (body.mat === 'crate') {
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-hw, -hh);
    ctx.lineTo(hw, hh);
    ctx.moveTo(hw, -hh);
    ctx.lineTo(-hw, hh);
    ctx.stroke();
    ctx.strokeRect(-hw + 6, -hh + 6, body.w - 12, body.h - 12);
  } else if (body.mat === 'steel') {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fillRect(-hw, -hh, body.w, hh * 0.5);
  }
  ctx.restore();
}

// ---- the full frame -----------------------------------------------------

export function drawWorld(ctx, world, effects, ghost, width, height) {
  drawBackground(ctx, width, height, world.time);
  // Constraints first, so bodies draw over their own joints.
  for (const c of world.constraints) {
    const pa = anchorWorld(c.a, c.ax, c.ay);
    const pb = c.b ? anchorWorld(c.b, c.bx, c.by) : { x: c.bx, y: c.by };
    if (c.type === 'spring') {
      drawSpring(ctx, pa.x, pa.y, pb.x, pb.y);
    } else if (c.type === 'rope') {
      ctx.strokeStyle = '#8a6a3b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
    }
    if (c.type === 'pin') {
      ctx.fillStyle = '#2f3542';
      ctx.beginPath();
      ctx.arc((pa.x + pb.x) / 2, (pa.y + pb.y) / 2, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f5f5f5';
      ctx.beginPath();
      ctx.arc((pa.x + pb.x) / 2, (pa.y + pb.y) / 2, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // The mouse grab line.
  if (world.grab) {
    const p = anchorWorld(world.grab.body, world.grab.lx, world.grab.ly);
    ctx.strokeStyle = 'rgba(47, 53, 66, 0.7)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(world.grab.tx, world.grab.ty);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  for (const body of world.bodies) {
    // Walls are plain slabs; link anchors share the 'wall' material but
    // are tiny circles and stay invisible.
    if (body.mat === 'wall' && body.kind === 'box') {
      ctx.save();
      ctx.translate(body.x, body.y);
      ctx.rotate(body.angle);
      ctx.fillStyle = body.color;
      ctx.fillRect(-body.w / 2, -body.h / 2, body.w, body.h);
      ctx.restore();
      continue;
    }
    if (body.mat === 'wall') continue;
    if (body.kind === 'circle') drawCircleBody(ctx, body);
    else drawBoxBody(ctx, body);
  }
  // Particles and blast rings.
  for (const p of effects.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const r of effects.rings) {
    ctx.globalAlpha = Math.max(0, r.life / r.maxLife);
    ctx.strokeStyle = '#ff9f1c';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (ghost) drawGhost(ctx, ghost);
}

function drawSpring(ctx, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;
  const coils = Math.max(3, Math.floor(len / 16));
  ctx.strokeStyle = '#e84118';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  for (let i = 1; i < coils; i++) {
    const t = i / coils;
    const off = i % 2 === 0 ? 8 : -8;
    ctx.lineTo(x1 + dx * t + px * off, y1 + dy * t + py * off);
  }
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

// The dashed outline of whatever the current tool would spawn at the
// cursor, plus the anchor line while a spring or rope is being aimed.
function drawGhost(ctx, ghost) {
  ctx.save();
  ctx.setLineDash([7, 5]);
  ctx.lineWidth = 2;
  if (ghost.kind === 'ball') {
    ctx.strokeStyle = 'rgba(232, 93, 117, 0.9)';
    ctx.beginPath();
    ctx.arc(ghost.x, ghost.y, ghost.r, 0, Math.PI * 2);
    ctx.stroke();
  } else if (ghost.kind === 'box' || ghost.kind === 'plank') {
    ctx.strokeStyle = 'rgba(176, 125, 69, 0.9)';
    ctx.save();
    ctx.translate(ghost.x, ghost.y);
    ctx.rotate(ghost.angle ?? 0);
    ctx.strokeRect(-ghost.w / 2, -ghost.h / 2, ghost.w, ghost.h);
    ctx.restore();
  } else if (ghost.kind === 'bomb') {
    ctx.strokeStyle = 'rgba(255, 159, 28, 0.9)';
    ctx.beginPath();
    ctx.arc(ghost.x, ghost.y, ghost.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(ghost.x, ghost.y, 6, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (ghost.from) {
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(47, 53, 66, 0.8)';
    ctx.beginPath();
    ctx.moveTo(ghost.from.x, ghost.from.y);
    ctx.lineTo(ghost.x, ghost.y);
    ctx.stroke();
  }
  ctx.restore();
}

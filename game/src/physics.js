// physics.js — the hand-written 2D rigid-body engine behind Tumble Yard.
//
// No library: circles and boxes, gravity, impulse collisions with
// restitution and friction, springs, ropes and pin joints, all integrated
// with fixed substeps so a scene plays the same way every run.
//
// Bodies are plain objects:
//   kind 'circle' | 'box', x, y (centre), vx, vy, angle, va (spin),
//   w, h (box), r (circle), mass, invMass, inertia, invInertia,
//   rest (bounciness 0..1), fric (0..1), color, mat (material name),
//   static (never moves), motor (target spin for driven wheels, 0 = none).

let nextBodyId = 1;
let nextConstraintId = 1;

export function createBody(options) {
  const body = {
    id: nextBodyId++,
    kind: options.kind ?? 'box',
    x: options.x ?? 0,
    y: options.y ?? 0,
    vx: options.vx ?? 0,
    vy: options.vy ?? 0,
    angle: options.angle ?? 0,
    va: options.va ?? 0,
    w: options.w ?? 40,
    h: options.h ?? 40,
    r: options.r ?? 20,
    rest: options.rest ?? 0.2,
    fric: options.fric ?? 0.5,
    color: options.color ?? '#8a94a6',
    mat: options.mat ?? 'steel',
    static: options.static ?? false,
    motor: options.motor ?? 0,
    label: options.label ?? '',
  };
  const density = options.density ?? 1;
  if (body.kind === 'circle') {
    body.mass = density * Math.PI * body.r * body.r * 0.001;
    body.inertia = 0.5 * body.mass * body.r * body.r;
  } else {
    body.mass = density * body.w * body.h * 0.001;
    body.inertia = (body.mass * (body.w * body.w + body.h * body.h)) / 12;
  }
  if (body.static) {
    body.invMass = 0;
    body.invInertia = 0;
  } else {
    body.invMass = 1 / body.mass;
    body.invInertia = 1 / body.inertia;
  }
  return body;
}

export function createWorld(width, height) {
  return {
    width,
    height,
    gravity: { x: 0, y: 1400 },
    bodies: [],
    constraints: [],
    // The mouse grab is a constraint like any other, replaced as the
    // player grabs and releases bodies.
    grab: null,
    time: 0,
  };
}

export function addBody(world, body) {
  world.bodies.push(body);
  return body;
}

export function removeBody(world, body) {
  world.bodies = world.bodies.filter((b) => b !== body);
  world.constraints = world.constraints.filter((c) => c.a !== body && c.b !== body);
  if (world.grab && world.grab.body === body) world.grab = null;
}

export function addConstraint(world, constraint) {
  constraint.id = nextConstraintId++;
  world.constraints.push(constraint);
  return constraint;
}

// A spring pulls two anchor points toward their rest length; a rope only
// stops them drifting further apart; a pin welds two anchor points
// together (axles, hinges). Anchors are local offsets from each body.
export function springConstraint(a, b, ax, ay, bx, by, rest, stiff) {
  return { type: 'spring', a, b, ax, ay, bx, by, rest, stiff: stiff ?? 120, damp: 10 };
}

export function ropeConstraint(a, b, ax, ay, bx, by, rest) {
  return { type: 'rope', a, b, ax, ay, bx, by, rest };
}

export function pinConstraint(a, b, ax, ay, bx, by) {
  return { type: 'pin', a, b, ax, ay, bx, by, rest: 0 };
}

// Rotate a local offset by a body's angle and add the body's centre.
export function anchorWorld(body, lx, ly) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
}

function applyImpulse(body, jx, jy, px, py) {
  if (body.invMass === 0) return;
  body.vx += jx * body.invMass;
  body.vy += jy * body.invMass;
  const rx = px - body.x;
  const ry = py - body.y;
  body.va += body.invInertia * (rx * jy - ry * jx);
}

// One fixed substep: forces, integration, constraints, collisions.
export function stepWorld(world, dt) {
  const sub = 3;
  const h = dt / sub;
  for (let i = 0; i < sub; i++) {
    applyForces(world, h);
    integrate(world, h);
    solveConstraints(world);
    solveCollisions(world);
  }
  world.time += dt;
}

function applyForces(world, h) {
  for (const body of world.bodies) {
    if (body.invMass === 0) continue;
    body.vy += world.gravity.y * h;
    body.vx += world.gravity.x * h;
    // A driven wheel eases its spin toward its motor target. The ease is
    // deliberately strong: contact friction constantly brakes the spin,
    // so a gentle motor would crawl instead of drive.
    if (body.motor !== 0) {
      body.va += (body.motor - body.va) * Math.min(1, 25 * h);
    }
    // Gentle air drag so nothing spins or slides forever.
    body.vx *= 1 - 0.02 * h * 60 * 0.016;
    body.vy *= 1 - 0.005 * h * 60 * 0.016;
    body.va *= 1 - 0.05 * h * 60 * 0.016;
  }
  // Springs are forces; ropes and pins are solved positionally below.
  for (const c of world.constraints) {
    if (c.type !== 'spring') continue;
    const pa = anchorWorld(c.a, c.ax, c.ay);
    const pb = c.b ? anchorWorld(c.b, c.bx, c.by) : { x: c.bx, y: c.by };
    let dx = pb.x - pa.x;
    let dy = pb.y - pa.y;
    const dist = Math.hypot(dx, dy) || 0.0001;
    dx /= dist;
    dy /= dist;
    const stretch = dist - c.rest;
    const relVx = (c.b ? c.b.vx : 0) - c.a.vx;
    const relVy = (c.b ? c.b.vy : 0) - c.a.vy;
    const along = relVx * dx + relVy * dy;
    const force = c.stiff * stretch + c.damp * along;
    const fx = dx * force;
    const fy = dy * force;
    applyImpulse(c.a, fx * h, fy * h, pa.x, pa.y);
    if (c.b) applyImpulse(c.b, -fx * h, -fy * h, pb.x, pb.y);
  }
  // The mouse grab is a stiff spring to the cursor.
  const grab = world.grab;
  if (grab) {
    const p = anchorWorld(grab.body, grab.lx, grab.ly);
    const dx = grab.tx - p.x;
    const dy = grab.ty - p.y;
    const dist = Math.hypot(dx, dy) || 0.0001;
    const pull = Math.min(dist * 40, 900);
    applyImpulse(grab.body, (dx / dist) * pull * h * grab.body.mass, (dy / dist) * pull * h * grab.body.mass, p.x, p.y);
    grab.body.va *= 0.92;
  }
}

function integrate(world, h) {
  for (const body of world.bodies) {
    if (body.invMass === 0) continue;
    body.x += body.vx * h;
    body.y += body.vy * h;
    body.angle += body.va * h;
  }
}

// Positional solve for ropes (never longer than rest) and pins (anchors
// held together). Two passes per substep keep chains from stretching.
function solveConstraints(world) {
  for (let pass = 0; pass < 2; pass++) {
    for (const c of world.constraints) {
      if (c.type === 'spring') continue;
      const pa = anchorWorld(c.a, c.ax, c.ay);
      const pb = c.b ? anchorWorld(c.b, c.bx, c.by) : { x: c.bx, y: c.by };
      let dx = pb.x - pa.x;
      let dy = pb.y - pa.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      if (c.type === 'rope' && dist <= c.rest) continue;
      const error = dist - c.rest;
      dx /= dist;
      dy /= dist;
      const totalInv = c.a.invMass + (c.b ? c.b.invMass : 0);
      if (totalInv === 0) continue;
      const stiff = c.type === 'pin' ? 0.9 : 0.6;
      const push = (error * stiff) / totalInv;
      c.a.x += dx * push * c.a.invMass;
      c.a.y += dy * push * c.a.invMass;
      if (c.b) {
        c.b.x -= dx * push * c.b.invMass;
        c.b.y -= dy * push * c.b.invMass;
      }
      // Kill the separating velocity along the constraint so ropes and
      // pins do not bounce.
      const rvx = (c.b ? c.b.vx : 0) - c.a.vx;
      const rvy = (c.b ? c.b.vy : 0) - c.a.vy;
      const along = rvx * dx + rvy * dy;
      if (along > 0) {
        const j = along / totalInv;
        applyImpulse(c.a, dx * j, dy * j, pa.x, pa.y);
        if (c.b) applyImpulse(c.b, -dx * j, -dy * j, pb.x, pb.y);
      }
    }
  }
}

// ---- collisions -------------------------------------------------------

function boxCorners(body) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  const hw = body.w / 2;
  const hh = body.h / 2;
  const local = [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ];
  return local.map(([lx, ly]) => ({
    x: body.x + lx * c - ly * s,
    y: body.y + lx * s + ly * c,
  }));
}

function solveCollisions(world) {
  const bodies = world.bodies;
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i];
      const b = bodies[j];
      if (a.invMass === 0 && b.invMass === 0) continue;
      // Cheap broad phase: bounding circles.
      const ra = a.kind === 'circle' ? a.r : Math.hypot(a.w, a.h) / 2;
      const rb = b.kind === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      if (dx * dx + dy * dy > (ra + rb) * (ra + rb)) continue;
      if (a.kind === 'circle' && b.kind === 'circle') collideCircleCircle(a, b);
      else if (a.kind === 'circle') collideCircleBox(a, b);
      else if (b.kind === 'circle') collideCircleBox(b, a);
      else collideBoxBox(a, b);
    }
  }
}

function resolveContact(a, b, nx, ny, penetration, px, py) {
  const totalInv = a.invMass + b.invMass;
  if (totalInv === 0) return;
  // Positional correction: push apart, leaving a hair of slop.
  const slop = 0.5;
  const correction = Math.max(penetration - slop, 0) * 0.8;
  a.x -= nx * correction * (a.invMass / totalInv);
  a.y -= ny * correction * (a.invMass / totalInv);
  b.x += nx * correction * (b.invMass / totalInv);
  b.y += ny * correction * (b.invMass / totalInv);
  // Relative velocity at the contact point, including spin.
  const rax = px - a.x;
  const ray = py - a.y;
  const rbx = px - b.x;
  const rby = py - b.y;
  const rvx = b.vx + -b.va * rby - (a.vx + -a.va * ray);
  const rvy = b.vy + b.va * rbx - (a.vy + a.va * rax);
  const vn = rvx * nx + rvy * ny;
  if (vn >= 0) return;
  const rest = Math.min(a.rest, b.rest);
  const bounce = vn < -120 ? -vn * rest : 0;
  const rnA = rax * ny - ray * nx;
  const rnB = rbx * ny - rby * nx;
  const kn = totalInv + rnA * rnA * a.invInertia + rnB * rnB * b.invInertia;
  const jn = (-vn + bounce) / kn;
  const jx = nx * jn;
  const jy = ny * jn;
  applyImpulse(a, -jx, -jy, px, py);
  applyImpulse(b, jx, jy, px, py);
  // Friction, clamped by the normal impulse.
  const tx = -ny;
  const ty = nx;
  const rvx2 = b.vx + -b.va * rby - (a.vx + -a.va * ray);
  const rvy2 = b.vy + b.va * rbx - (a.vy + a.va * rax);
  const vt = rvx2 * tx + rvy2 * ty;
  const rtA = rax * ty - ray * tx;
  const rtB = rbx * ty - rby * tx;
  const kt = totalInv + rtA * rtA * a.invInertia + rtB * rtB * b.invInertia;
  let jt = -vt / kt;
  const mu = Math.sqrt(a.fric * b.fric);
  jt = Math.max(-jn * mu, Math.min(jn * mu, jt));
  applyImpulse(a, -tx * jt, -ty * jt, px, py);
  applyImpulse(b, tx * jt, ty * jt, px, py);
}

function collideCircleCircle(a, b) {
  let dx = b.x - a.x;
  let dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = a.r + b.r;
  if (dist >= min || dist === 0) return;
  dx /= dist;
  dy /= dist;
  resolveContact(a, b, dx, dy, min - dist, a.x + dx * a.r, a.y + dy * a.r);
}

function collideCircleBox(circle, box) {
  const c = Math.cos(-box.angle);
  const s = Math.sin(-box.angle);
  const lx = (circle.x - box.x) * c - (circle.y - box.y) * s;
  const ly = (circle.x - box.x) * s + (circle.y - box.y) * c;
  const hw = box.w / 2;
  const hh = box.h / 2;
  const cx = Math.max(-hw, Math.min(hw, lx));
  const cy = Math.max(-hh, Math.min(hh, ly));
  let dx = lx - cx;
  let dy = ly - cy;
  const distSq = dx * dx + dy * dy;
  if (distSq > circle.r * circle.r) return;
  let nx;
  let ny;
  let penetration;
  let px;
  let py;
  if (distSq > 0.0001) {
    const dist = Math.sqrt(distSq);
    nx = dx / dist;
    ny = dy / dist;
    penetration = circle.r - dist;
    px = box.x + (cx * Math.cos(box.angle) - cy * Math.sin(box.angle));
    py = box.y + (cx * Math.sin(box.angle) + cy * Math.cos(box.angle));
  } else {
    // Centre inside the box: push out along the shallowest axis.
    const pushX = hw - Math.abs(lx);
    const pushY = hh - Math.abs(ly);
    if (pushX < pushY) {
      nx = lx < 0 ? -1 : 1;
      ny = 0;
      penetration = pushX + circle.r;
    } else {
      nx = 0;
      ny = ly < 0 ? -1 : 1;
      penetration = pushY + circle.r;
    }
    // (nx, ny) are still in the box's local frame; the shared code below
    // rotates them into world space before resolving.
    px = circle.x;
    py = circle.y;
  }
  // Normal must point from the box toward the circle.
  const wx = Math.cos(box.angle);
  const wy = Math.sin(box.angle);
  const worldNx = nx * wx - ny * wy;
  const worldNy = nx * wy + ny * wx;
  resolveContact(box, circle, worldNx, worldNy, penetration, px, py);
}

function projectOnto(corners, ax, ay) {
  let min = Infinity;
  let max = -Infinity;
  for (const p of corners) {
    const d = p.x * ax + p.y * ay;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return { min, max };
}

function collideBoxBox(a, b) {
  const ca = boxCorners(a);
  const cb = boxCorners(b);
  const axes = [
    { x: Math.cos(a.angle), y: Math.sin(a.angle) },
    { x: -Math.sin(a.angle), y: Math.cos(a.angle) },
    { x: Math.cos(b.angle), y: Math.sin(b.angle) },
    { x: -Math.sin(b.angle), y: Math.cos(b.angle) },
  ];
  let bestOverlap = Infinity;
  let bestAxis = null;
  for (const axis of axes) {
    const pa = projectOnto(ca, axis.x, axis.y);
    const pb = projectOnto(cb, axis.x, axis.y);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap <= 0) return;
    if (overlap < bestOverlap) {
      bestOverlap = overlap;
      bestAxis = axis;
    }
  }
  // Face the axis from a toward b.
  let nx = bestAxis.x;
  let ny = bestAxis.y;
  if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  // Contact point: the deepest vertex of b inside a, or vice versa.
  let deepest = null;
  let deepestDepth = -Infinity;
  for (const p of cb) {
    const local = (p.x - a.x) * Math.cos(-a.angle) - (p.y - a.y) * Math.sin(-a.angle);
    const localY = (p.x - a.x) * Math.sin(-a.angle) + (p.y - a.y) * Math.cos(-a.angle);
    const depth = Math.min(a.w / 2 - Math.abs(local), a.h / 2 - Math.abs(localY));
    if (depth > deepestDepth) {
      deepestDepth = depth;
      deepest = p;
    }
  }
  for (const p of ca) {
    const local = (p.x - b.x) * Math.cos(-b.angle) - (p.y - b.y) * Math.sin(-b.angle);
    const localY = (p.x - b.x) * Math.sin(-b.angle) + (p.y - b.y) * Math.cos(-b.angle);
    const depth = Math.min(b.w / 2 - Math.abs(local), b.h / 2 - Math.abs(localY));
    if (depth > deepestDepth) {
      deepestDepth = depth;
      deepest = p;
    }
  }
  const px = deepest ? deepest.x : (a.x + b.x) / 2;
  const py = deepest ? deepest.y : (a.y + b.y) / 2;
  resolveContact(a, b, nx, ny, bestOverlap, px, py);
}

// ---- bomb ---------------------------------------------------------------

// A radial blast: everything nearby is flung away from (x, y), harder the
// closer it is. Returns how many bodies were hit, for the score popups.
export function explode(world, x, y, radius, power) {
  let hits = 0;
  for (const body of world.bodies) {
    if (body.invMass === 0) continue;
    const dx = body.x - x;
    const dy = body.y - y;
    const dist = Math.hypot(dx, dy) || 1;
    if (dist > radius) continue;
    const falloff = 1 - dist / radius;
    const strength = power * falloff;
    const nx = dx / dist;
    const ny = dy / dist;
    body.vx += nx * strength;
    body.vy += ny * strength - strength * 0.35;
    // Deterministic spin from the body id, so a staged blast replays.
    body.va += ((body.id * 2654435761) % 1000) / 1000 - 0.5;
    hits++;
  }
  return hits;
}

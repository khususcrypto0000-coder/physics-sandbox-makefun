// main.js — Tumble Yard's bootstrap: reads ?shot= and ?seed=, stages the
// scene, runs the fixed-timestep loop and wires input and UI together.
//
// Shot scenes (deterministic per seed, used for the screenshots):
//   tower   — a wrecking ball swings into a tall stack, mid-collapse
//   play    — a rain of parts over ramps, everything in motion
//   vehicle — a motor cart jumps a ramp and smashes through crates
//   build   — a half-finished bridge; the toolbar is the point
// No shot param means free play on an empty yard.

import { createWorld, stepWorld, explode, addBody, addConstraint, createBody, removeBody, springConstraint, ropeConstraint, pinConstraint, anchorWorld } from './physics.js';
import { mulberry32, seedFor } from './rng.js';
import {
  WORLD_WIDTH, WORLD_HEIGHT, GROUND_Y, CHALLENGES,
  addGround, spawnBall, spawnBox, spawnPlank,
  buildTowerScene, buildPlayScene, buildVehicleScene, buildBuildScene,
} from './world.js';
import { createEffects, burst, blastRing, updateEffects, drawWorld } from './render.js';
import { createInput } from './input.js';
import {
  GRAVITY_MODES, buildToolbar, buildChallengeList, setActiveTool, setPaused,
  setGravityLabel, setSceneTitle, setStats, setChallengeState, toast,
} from './ui.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = WORLD_WIDTH;
canvas.height = WORLD_HEIGHT;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot') ?? '';
const seed = Number.parseInt(params.get('seed') ?? '1', 10) || 1;
const rng = mulberry32(seedFor(shot || 'free', seed));

const world = createWorld(WORLD_WIDTH, WORLD_HEIGHT);
const effects = createEffects();
let paused = false;
let gravityIndex = 0;
let stars = 0;
const starsWon = new Set();
let activeChallenge = null;
let challengeCheckAt = 0;
let spawnCount = 0;

const SHOTS = {
  tower: buildTowerScene,
  play: buildPlayScene,
  vehicle: buildVehicleScene,
  build: buildBuildScene,
};

function stageScene() {
  const builder = SHOTS[shot];
  if (builder) {
    const meta = builder(world, rng);
    setSceneTitle(meta.title, meta.hint);
  } else {
    addGround(world);
    // A few starter parts so free play never opens on an empty yard.
    spawnBall(world, 300, 400, 26, 'steel');
    spawnBox(world, 640, 560, 70, 60, 'crate');
    spawnPlank(world, 900, 500, 160, 0.2);
    setSceneTitle('Free Play', 'Build anything. Break everything. Keys 1–8 switch tools.');
  }
}

stageScene();

// `?t=<steps>` fast-forwards the simulation by that many fixed steps
// before the first frame. Screenshots use it so the staged moment is
// exact even when the browser's frame clock runs slowly (headless
// screenshots): `?shot=tower&seed=1&t=120` is the tower two seconds in,
// the ball already smashing through it.
const preSteps = Math.max(0, Math.min(600, Number.parseInt(params.get('t') ?? '0', 10) || 0));
for (let i = 0; i < preSteps; i++) stepWorld(world, 1 / 60);

function rebuildForChallenge(challengeId) {
  world.bodies = [];
  world.constraints = [];
  world.grab = null;
  world.time = 0;
  const challenge = CHALLENGES.find((c) => c.id === challengeId);
  activeChallenge = challenge.build(world, mulberry32(seedFor(challengeId, 7)));
  setSceneTitle(activeChallenge.name, activeChallenge.goal);
  setChallengeState(challengeId, 'in progress', activeChallenge.goal);
  toast(`${activeChallenge.name} — ${activeChallenge.goal}`);
}

buildToolbar({
  onTool: (id) => input.setTool(id),
  onPause: () => togglePause(),
  onGravity: () => cycleGravity(),
  onClear: () => clearParts(),
});
buildChallengeList(CHALLENGES, { onChallenge: rebuildForChallenge });

const input = createInput(canvas, {
  pick: pickBody,
  spawn: spawnAt,
  bomb: detonate,
  erase: eraseBody,
  link: linkBodies,
  grabStart: (body, x, y) => {
    const local = toLocal(body, x, y);
    world.grab = { body, lx: local.x, ly: local.y, tx: x, ty: y };
  },
  grabMove: (x, y) => {
    if (world.grab) {
      world.grab.tx = x;
      world.grab.ty = y;
    }
  },
  grabEnd: () => {
    world.grab = null;
  },
  togglePause,
  cycleGravity,
  clear: clearParts,
  toolChanged: (id) => setActiveTool(id),
});
setActiveTool('grab');

function togglePause() {
  paused = !paused;
  setPaused(paused);
}

function cycleGravity() {
  gravityIndex = (gravityIndex + 1) % GRAVITY_MODES.length;
  const mode = GRAVITY_MODES[gravityIndex];
  world.gravity.x = mode.x;
  world.gravity.y = mode.y;
  setGravityLabel(mode.label);
  toast(mode.label);
}

function clearParts() {
  for (const body of [...world.bodies]) {
    if (!body.static) removeBody(world, body);
  }
  world.constraints = world.constraints.filter((c) => c.a.static && (!c.b || c.b.static));
  world.grab = null;
  toast('Yard cleared.');
}

// ---- picking and spawning -------------------------------------------------

function toLocal(body, x, y) {
  const c = Math.cos(-body.angle);
  const s = Math.sin(-body.angle);
  const dx = x - body.x;
  const dy = y - body.y;
  return { x: dx * c - dy * s, y: dx * s + dy * c };
}

function pickBody(x, y) {
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const body = world.bodies[i];
    if (body.static || body.mat === 'wall' || body.mat === 'ground') continue;
    if (body.kind === 'circle') {
      if (Math.hypot(x - body.x, y - body.y) <= body.r + 4) return body;
    } else {
      const local = toLocal(body, x, y);
      if (Math.abs(local.x) <= body.w / 2 + 4 && Math.abs(local.y) <= body.h / 2 + 4) return body;
    }
  }
  return null;
}

const SPAWN_MATS = ['steel', 'rubber', 'bouncy', 'wood'];

function spawnAt(tool, x, y, _angle, dragEnd) {
  const cx = Math.max(30, Math.min(WORLD_WIDTH - 30, x));
  const cy = Math.max(30, Math.min(GROUND_Y - 30, y));
  if (tool === 'ball') {
    const mat = SPAWN_MATS[spawnCount % SPAWN_MATS.length];
    spawnBall(world, cx, cy, 22, mat);
  } else if (tool === 'box') {
    spawnBox(world, cx, cy, 56, 48, spawnCount % 2 ? 'crate' : 'wood');
  } else if (tool === 'plank' && dragEnd) {
    const dx = dragEnd.x - x;
    const dy = dragEnd.y - y;
    const len = Math.max(50, Math.min(280, Math.hypot(dx, dy)));
    if (len < 50) return;
    const angle = Math.atan2(dy, dx);
    const mx = x + (Math.cos(angle) * len) / 2;
    const my = y + (Math.sin(angle) * len) / 2;
    spawnPlank(world, mx, my, len, angle);
  }
  spawnCount++;
  burst(effects, cx, cy, '#ffffff', 6, 60);
}

function linkBodies(tool, from, to) {
  const a = from.body;
  const b = to.body;
  const pa = a ? anchorWorld(a, toLocal(a, from.x, from.y).x, toLocal(a, from.x, from.y).y) : { x: from.x, y: from.y };
  const pb = b ? anchorWorld(b, toLocal(b, to.x, to.y).x, toLocal(b, to.x, to.y).y) : { x: to.x, y: to.y };
  const rest = Math.hypot(pb.x - pa.x, pb.y - pa.y);
  if (tool === 'spring') {
    addConstraint(world, springConstraint(
      a ?? staticAnchor(from.x, from.y), b ?? staticAnchor(to.x, to.y),
      a ? toLocal(a, from.x, from.y).x : 0, a ? toLocal(a, from.x, from.y).y : 0,
      b ? toLocal(b, to.x, to.y).x : 0, b ? toLocal(b, to.x, to.y).y : 0,
      Math.max(40, rest), 110,
    ));
  } else {
    addConstraint(world, ropeConstraint(
      a ?? staticAnchor(from.x, from.y), b ?? staticAnchor(to.x, to.y),
      a ? toLocal(a, from.x, from.y).x : 0, a ? toLocal(a, from.x, from.y).y : 0,
      b ? toLocal(b, to.x, to.y).x : 0, b ? toLocal(b, to.x, to.y).y : 0,
      Math.max(30, rest),
    ));
  }
  burst(effects, (pa.x + pb.x) / 2, (pa.y + pb.y) / 2, '#e84118', 8, 80);
  toast(tool === 'spring' ? 'Spring linked.' : 'Rope tied.');
}

// A fixed point in the world, used when a link starts or ends on empty
// space instead of a part.
function staticAnchor(x, y) {
  return addBody(world, createBody({
    kind: 'circle', x, y, r: 2, static: true, color: '#2f3542', mat: 'wall',
  }));
}

function detonate(x, y) {
  const hits = explode(world, x, y, 170, 950);
  burst(effects, x, y, '#ff9f1c', 40, 420);
  burst(effects, x, y, '#57606f', 20, 260);
  blastRing(effects, x, y);
  toast(hits > 0 ? `BOOM! ${hits} part${hits === 1 ? '' : 's'} launched.` : 'BOOM! Nothing in range.');
}

function eraseBody(body) {
  burst(effects, body.x, body.y, body.color, 16, 180);
  removeBody(world, body);
}

// ---- the loop -------------------------------------------------------------

let lastTime = performance.now();
let accumulator = 0;
const STEP = 1 / 60;
let hudAt = 0;
let fpsFrames = 0;
let fpsAt = lastTime;
let fps = 0;

function updateHud() {
  setStats(world.bodies.filter((b) => !b.static).length, world.constraints.length, stars, CHALLENGES.length);
  // The frame counter only shows once a real measurement exists, so a
  // headless render never prints a misleading "0 fps".
  const fpsEl = document.getElementById('fps');
  if (fpsEl && fps > 0) fpsEl.textContent = `${fps} fps`;
}

// The HUD is painted once up front so the counts are never stale, even
// on the first frame.
updateHud();

function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - lastTime) / 1000;
  lastTime = now;
  if (dt > 0.1) dt = 0.1;
  fpsFrames++;
  if (now - fpsAt >= 500) {
    fps = Math.round((fpsFrames * 1000) / (now - fpsAt));
    fpsFrames = 0;
    fpsAt = now;
  }
  if (!paused) {
    accumulator += dt;
    let steps = 0;
    while (accumulator >= STEP && steps < 5) {
      stepWorld(world, STEP);
      accumulator -= STEP;
      steps++;
    }
    if (steps === 5) accumulator = 0;
    updateEffects(effects, dt);
  }
  // Challenge progress, checked twice a second.
  if (activeChallenge && now - challengeCheckAt > 500) {
    challengeCheckAt = now;
    const result = activeChallenge.check();
    setChallengeState(activeChallenge.id, result.done ? '★ done!' : 'in progress', result.progress);
    if (result.done && !starsWon.has(activeChallenge.id)) {
      starsWon.add(activeChallenge.id);
      stars++;
      burst(effects, 640, 300, '#ffd94d', 60, 500);
      toast(`★ Challenge complete: ${activeChallenge.name}! (${stars}/${CHALLENGES.length} stars)`);
    }
  }
  drawWorld(ctx, world, effects, input.ghost(), WORLD_WIDTH, WORLD_HEIGHT);
  if (now - hudAt > 250) {
    hudAt = now;
    updateHud();
  }
}

requestAnimationFrame(frame);

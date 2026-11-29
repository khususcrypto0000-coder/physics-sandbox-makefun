// world.js — staging: the ground, the materials, the four ?shot= demo
// scenes and the three build challenges. Every scene is built from the
// same spawn helpers the player uses, so a screenshot shows the real game.
//
// The playfield is a fixed 1280 x 720 logical space. The ground's top
// edge sits at y = 660; walls close the left and right sides.

import { addBody, addConstraint, createBody, pinConstraint, ropeConstraint, springConstraint } from './physics.js';
import { pick, range, rangeInt } from './rng.js';

export const WORLD_WIDTH = 1280;
export const WORLD_HEIGHT = 720;
export const GROUND_Y = 660;

// Material presets: colour, bounciness and grip. Planks are long thin
// wood boxes; crates are chunky and grippy; bouncy balls are pink and
// lively; iron is heavy and dull.
export const MATERIALS = {
  wood: { color: '#b07d45', rest: 0.15, fric: 0.7 },
  crate: { color: '#c9903f', rest: 0.1, fric: 0.9 },
  steel: { color: '#7d8aa0', rest: 0.35, fric: 0.35 },
  rubber: { color: '#3a3f4a', rest: 0.55, fric: 0.9 },
  bouncy: { color: '#e85d75', rest: 0.85, fric: 0.4 },
  stone: { color: '#8d8578', rest: 0.05, fric: 0.8 },
  iron: { color: '#4a4f58', rest: 0.1, fric: 0.5 },
};

export function addGround(world) {
  addBody(world, createBody({
    kind: 'box', x: 640, y: 690, w: 1500, h: 60, static: true,
    color: '#5d7a4a', mat: 'ground', rest: 0.2, fric: 0.9,
  }));
  addBody(world, createBody({
    kind: 'box', x: -30, y: 360, w: 60, h: 760, static: true,
    color: '#6b7280', mat: 'wall', rest: 0.3, fric: 0.4,
  }));
  addBody(world, createBody({
    kind: 'box', x: 1310, y: 360, w: 60, h: 760, static: true,
    color: '#6b7280', mat: 'wall', rest: 0.3, fric: 0.4,
  }));
}

// ---- spawn helpers (the same ones the toolbar uses) --------------------

export function spawnBall(world, x, y, r, mat = 'steel') {
  const m = MATERIALS[mat] ?? MATERIALS.steel;
  return addBody(world, createBody({
    kind: 'circle', x, y, r, color: m.color, rest: m.rest, fric: m.fric,
    mat, density: mat === 'iron' ? 3 : mat === 'bouncy' ? 0.7 : 1,
  }));
}

export function spawnBox(world, x, y, w, h, mat = 'crate') {
  const m = MATERIALS[mat] ?? MATERIALS.crate;
  return addBody(world, createBody({
    kind: 'box', x, y, w, h, color: m.color, rest: m.rest, fric: m.fric, mat,
  }));
}

export function spawnPlank(world, x, y, w, angle = 0, mat = 'wood') {
  const m = MATERIALS[mat] ?? MATERIALS.wood;
  return addBody(world, createBody({
    kind: 'box', x, y, w, h: 14, angle, color: m.color,
    rest: m.rest, fric: m.fric, mat,
  }));
}

export function spawnStaticBox(world, x, y, w, h, angle = 0, color = '#6b7280') {
  return addBody(world, createBody({
    kind: 'box', x, y, w, h, angle, static: true, color, mat: 'stone',
    rest: 0.2, fric: 0.8,
  }));
}

// ---- demo scene: tower --------------------------------------------------
//
// A tall stack of crates and planks on the right, and a heavy iron
// wrecking ball on a rope swinging in from the left. The ball is released
// pulled back, so by screenshot time it has smashed into the tower and
// the stack is mid-collapse.
export function buildTowerScene(world, rng) {
  addGround(world);
  const towerX = 830;
  const levels = 9;
  for (let i = 0; i < levels; i++) {
    const y = GROUND_Y - 17 - i * 34;
    const jitter = range(rng, -4, 4);
    if (i % 3 === 2) {
      spawnPlank(world, towerX + jitter, y + 8, 150, range(rng, -0.03, 0.03));
    } else {
      spawnBox(world, towerX + jitter, y, 66, 32, i % 2 === 0 ? 'crate' : 'wood');
    }
  }
  // A prize crate balanced on top.
  spawnBox(world, towerX, GROUND_Y - 17 - levels * 34 - 16, 44, 32, 'bouncy');
  // A small side stack for the blast to scatter.
  spawnBox(world, 1010, GROUND_Y - 16, 60, 32, 'crate');
  spawnBox(world, 1010, GROUND_Y - 48, 60, 32, 'wood');
  spawnPlank(world, 1010, GROUND_Y - 72, 110, 0.05);
  // Wrecking ball: anchor high on the left, ball pulled back and released.
  const anchorX = 470;
  const anchorY = 60;
  const ropeLen = 470;
  const pullBack = 0.96; // radians from straight down, toward the left
  const ballX = anchorX - Math.sin(pullBack) * ropeLen;
  const ballY = anchorY + Math.cos(pullBack) * ropeLen;
  const ball = spawnBall(world, ballX, ballY, 34, 'iron');
  ball.vx = 60;
  addConstraint(world, ropeConstraint(ball, null, 0, 0, anchorX, anchorY, ropeLen));
  // A crane arm so the rope visibly hangs from something.
  spawnStaticBox(world, 470, 48, 260, 18, 0, '#3f4a5a');
  spawnStaticBox(world, 360, 120, 18, 150, 0, '#3f4a5a');
  return { title: 'Tower Smash', hint: 'The wrecking ball is already swinging — watch the tower come down.' };
}

// ---- demo scene: play ---------------------------------------------------
//
// A rain of assorted parts — balls, boxes, planks, a spring pair and a
// bouncy ball — dropped over a slanted ramp, all in motion.
export function buildPlayScene(world, rng) {
  addGround(world);
  spawnStaticBox(world, 300, 560, 320, 20, -0.32, '#7a6a55');
  spawnStaticBox(world, 1000, 520, 280, 20, 0.28, '#7a6a55');
  const mats = ['steel', 'rubber', 'bouncy', 'wood', 'crate', 'stone'];
  for (let i = 0; i < 22; i++) {
    const x = range(rng, 80, 1200);
    const y = range(rng, -40, 220);
    const roll = rng();
    if (roll < 0.45) {
      const ball = spawnBall(world, x, y, rangeInt(rng, 13, 30), pick(rng, mats));
      ball.vx = range(rng, -120, 120);
    } else if (roll < 0.75) {
      const box = spawnBox(world, x, y, rangeInt(rng, 34, 70), rangeInt(rng, 30, 60), pick(rng, mats));
      box.angle = range(rng, -0.6, 0.6);
      box.va = range(rng, -2, 2);
    } else {
      const plank = spawnPlank(world, x, y, rangeInt(rng, 90, 170), range(rng, -0.5, 0.5));
      plank.va = range(rng, -2, 2);
    }
  }
  // Two balls tied together by a spring, tumbling through the pile.
  const springA = spawnBall(world, 560, 60, 20, 'bouncy');
  const springB = spawnBall(world, 700, 30, 20, 'rubber');
  addConstraint(world, springConstraint(springA, springB, 0, 0, 0, 0, 110, 90));
  // A rope swing with a crate on the end, for good measure.
  const swing = spawnBox(world, 1050, 300, 54, 54, 'crate');
  addConstraint(world, ropeConstraint(swing, null, 0, -20, 1050, 120, 190));
  return { title: 'Part Rain', hint: 'Everything is falling, bouncing and tangling. Grab any part and throw it.' };
}

// ---- demo scene: vehicle ------------------------------------------------
//
// A little two-wheeled cart with a motor drives off a launch ramp, jumps
// the gap and smashes through a crate wall.
export function buildVehicleScene(world, rng) {
  addGround(world);
  // A launch ramp whose foot is buried in the floor, so the cart rolls
  // onto it smoothly instead of tripping on a sharp edge.
  spawnStaticBox(world, 420, 615, 380, 22, -0.3, '#7a6a55');
  // Crate wall to crash through, just past the landing.
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) {
      spawnBox(world, 790 + col * 62, GROUND_Y - 16 - row * 34, 58, 32, row === 0 ? 'crate' : 'wood');
    }
  }
  spawnBall(world, 1010, GROUND_Y - 18, 18, 'bouncy');
  // The cart starts on the flat floor, wheels resting on it, chassis
  // placed so the axle pins start exactly satisfied — no opening jolt.
  const chassis = spawnBox(world, 151, 629, 130, 26, 'steel');
  chassis.color = '#e07020';
  chassis.mat = 'steel';
  const wheelL = spawnBall(world, 110, 637, 23, 'rubber');
  const wheelR = spawnBall(world, 192, 637, 23, 'rubber');
  wheelL.motor = 9;
  wheelR.motor = 9;
  addConstraint(world, pinConstraint(chassis, wheelL, -42, 8, 0, 0));
  addConstraint(world, pinConstraint(chassis, wheelR, 42, 8, 0, 0));
  // A springy suspension link between the wheels, just for the look of it.
  addConstraint(world, springConstraint(wheelL, wheelR, 0, 0, 0, 0, 82, 60));
  void rng;
  return { title: 'Ramp Jump', hint: 'The cart drives itself — off the ramp, over the gap, through the crates.' };
}

// ---- demo scene: build --------------------------------------------------
//
// A half-finished bridge over a gap: three planks pinned in a chain,
// a ball waiting on the left bank, loose parts on the ground. The toolbar
// is the star here — the player finishes what the demo started.
export function buildBuildScene(world, rng) {
  addGround(world);
  // Two banks with a gap between x = 520 and x = 760.
  spawnStaticBox(world, 300, 620, 460, 80, 0, '#7a6a55');
  spawnStaticBox(world, 980, 620, 460, 80, 0, '#7a6a55');
  // Half a bridge: planks pinned end to end from the left bank.
  let prev = null;
  let prevX = 520;
  for (let i = 0; i < 3; i++) {
    const x = prevX + 62;
    const plank = spawnPlank(world, x, 596 - i * 4, 130, -0.04 * i);
    if (prev) {
      addConstraint(world, pinConstraint(prev, plank, 62, 0, -62, 0));
    } else {
      addConstraint(world, pinConstraint(plank, null, -62, 0, 520, 596));
    }
    prev = plank;
    prevX = x;
  }
  // The ball that wants to cross, and the goal crate on the far bank.
  spawnBall(world, 300, 560, 24, 'bouncy');
  spawnBox(world, 980, 556, 54, 54, 'crate');
  // Loose parts on the ground, ready to be placed.
  spawnPlank(world, 180, 560, 130, 0.1);
  spawnPlank(world, 380, 560, 130, -0.08);
  spawnBox(world, 120, 540, 48, 48, 'wood');
  void rng;
  return { title: 'Finish the Bridge', hint: 'Three planks are pinned. Place the rest, then roll the ball across.' };
}

// ---- challenges ---------------------------------------------------------
//
// The same scenes the player can pick from the sidebar, each with a win
// check the game loop runs. Stars are awarded in-session.

function buildToppleChallenge(world, rng) {
  addGround(world);
  const pedestalX = 820;
  spawnStaticBox(world, pedestalX, 620, 220, 20, 0, '#5d6b7a');
  const tower = [];
  for (let i = 0; i < 7; i++) {
    const y = 610 - 17 - i * 34;
    tower.push(spawnBox(world, pedestalX + range(rng, -3, 3), y, 62, 32, i % 2 ? 'wood' : 'crate'));
  }
  spawnBall(world, 200, GROUND_Y - 20, 26, 'iron');
  spawnBall(world, 120, GROUND_Y - 20, 20, 'steel');
  return {
    id: 'topple',
    name: 'Tower Topple',
    goal: 'Knock every block off the pedestal.',
    tower,
    pedestalX,
    check() {
      const left = tower.filter((b) => Math.abs(b.x - pedestalX) < 105 && b.y < 610).length;
      return { done: left === 0, progress: `${7 - left} / 7 blocks down` };
    },
  };
}

function buildBucketChallenge(world, rng) {
  addGround(world);
  void rng;
  // A bucket made of three static slabs on the right.
  spawnStaticBox(world, 1060, 600, 160, 20, 0, '#5d6b7a');
  spawnStaticBox(world, 985, 540, 20, 140, 0, '#5d6b7a');
  spawnStaticBox(world, 1135, 540, 20, 140, 0, '#5d6b7a');
  // A ledge on the left and balls to throw.
  spawnStaticBox(world, 200, 520, 220, 20, 0, '#7a6a55');
  spawnBall(world, 200, 470, 24, 'bouncy');
  spawnBall(world, 140, 470, 20, 'steel');
  spawnBall(world, 260, 470, 20, 'rubber');
  spawnPlank(world, 480, 620, 150, 0.15);
  return {
    id: 'bucket',
    name: 'Bucket Shot',
    goal: 'Get any ball into the bucket on the right.',
    check() {
      const inside = world.bodies.some(
        (b) => !b.static && b.kind === 'circle' && b.x > 1000 && b.x < 1120 && b.y > 520 && b.y < 600,
      );
      return { done: inside, progress: inside ? 'Ball in the bucket!' : 'No ball in the bucket yet' };
    },
  };
}

function buildBridgeChallenge(world, rng) {
  const scene = buildBuildScene(world, rng);
  void scene;
  return {
    id: 'bridge',
    name: 'Bridge the Gap',
    goal: 'Finish the bridge and get the ball to the far bank.',
    check() {
      const crossed = world.bodies.some(
        (b) => !b.static && b.kind === 'circle' && b.x > 780 && b.y < 620 && b.y > 480,
      );
      return { done: crossed, progress: crossed ? 'The ball made it across!' : 'The ball has not crossed yet' };
    },
  };
}

export const CHALLENGES = [
  { id: 'topple', name: 'Tower Topple', build: buildToppleChallenge },
  { id: 'bucket', name: 'Bucket Shot', build: buildBucketChallenge },
  { id: 'bridge', name: 'Bridge the Gap', build: buildBridgeChallenge },
];

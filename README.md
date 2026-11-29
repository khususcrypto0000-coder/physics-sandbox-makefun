[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/khususcrypto0000-coder/physics-sandbox-makefun/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/khususcrypto0000-coder/physics-sandbox-makefun/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

# Tumble Yard — Physics Sandbox

A complete 2D physics sandbox that runs offline from static files: no
network requests, no CDN, no libraries. The physics engine is hand-written
in plain canvas 2D JavaScript — gravity, circles, boxes, planks, impulse
collisions with restitution and friction, springs, ropes and pin joints.

Build anything, then break it. Drop balls, boxes and planks, tie parts
together with springs and ropes, grab and throw anything with the mouse,
and detonate bombs to scatter the whole yard. A wrecking ball, a motor cart
and a half-built bridge are staged for you, and three challenges give the
sandbox a goal: topple a tower, land a ball in a bucket, and bridge a gap.

## Controls

Mouse — everything is placed and thrown with the pointer:

| Tool | Key | What it does |
| --- | --- | --- |
| Grab | 1 | Pick a part up, drag it, drop it |
| Ball | 2 | Click to drop a ball |
| Box | 3 | Click to drop a box |
| Plank | 4 | Press and drag — length and angle follow the drag |
| Spring | 5 | Click two parts to link them with a spring |
| Rope | 6 | Click two parts to tie them with a rope |
| Bomb | 7 | Click to detonate |
| Erase | 8 | Click a part to remove it |

Keyboard: **Space** pauses, **G** cycles gravity (Earth → Moon → Zero-G),
**C** clears every part, **Esc** cancels a link and goes back to Grab.

Spring and rope links can also start or end on empty space, which anchors
them to a fixed point in the world — handy for swings and suspension
bridges. Wheels with a motor drive themselves; the demo cart rolls off its
ramp on its own.

## Demo scenes

Open the game with a `?shot=` parameter to stage a deterministic scene
(the same seed always stages the same scene):

- `?shot=tower&seed=1` — a wrecking ball swings into a tall stack
- `?shot=play&seed=1` — a rain of parts over ramps, everything in motion
- `?shot=vehicle&seed=1` — a motor cart jumps a ramp and smashes crates
- `?shot=build&seed=1` — a half-finished bridge to complete

## How to run

Any static server works — the game is plain files under `game/`:

```sh
node serve.ts
# open http://localhost:8080
```

or serve `game/` with any static server, for example
`python3 -m http.server` from the `game/` directory.

## How to build the hand-in

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts
```

This copies `game/` and `screenshots/` into `out/` and writes
`out/dossier.json` with the kit's vendored `buildDossier`.

## Layout

- `game/index.html` — page shell, toolbar, sidebar, canvas
- `game/src/main.js` — bootstrap, game loop, spawning, challenges
- `game/src/physics.js` — the rigid-body engine (collisions, constraints)
- `game/src/world.js` — materials, demo scenes, challenges
- `game/src/render.js` — canvas drawing, particles, effects
- `game/src/input.js` — mouse and keyboard tools
- `game/src/ui.js` — toolbar, challenge list, HUD
- `game/src/rng.js` — seeded random numbers for deterministic scenes
- `main.ts` — the hand-in program
- `serve.ts` — a tiny static server for local play
- `screenshots/` — real renders of the game in a browser

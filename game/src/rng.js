// rng.js — a tiny deterministic random-number source for Tumble Yard.
//
// Every demo scene (?shot=...&seed=...) draws its randomness from one of
// these generators, so the same seed always stages the same scene and the
// screenshots are reproducible. The game never calls Math.random for
// anything that affects a staged scene; free-play spawns use the same
// generator seeded from the clock instead.
export function mulberry32(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A float in [min, max) from a generator returned by mulberry32.
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

// An integer in [min, max] inclusive.
export function rangeInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

// One element of an array, picked uniformly.
export function pick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}

// A stable seed from a shot name plus the numeric seed in the URL, so
// `?shot=tower&seed=1` and `?shot=play&seed=1` stage different scenes
// even though they share the same seed number.
export function seedFor(shot, seed) {
  let hash = 2166136261;
  const text = `${shot}:${seed}`;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

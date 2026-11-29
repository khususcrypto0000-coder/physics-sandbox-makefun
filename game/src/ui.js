// ui.js — the DOM around the canvas: the build toolbar, the action
// buttons (pause, gravity, clear), the challenge sidebar and the HUD.
// The game itself is canvas; this is the chrome that makes it a sandbox.

import { TOOLS } from './input.js';

export const GRAVITY_MODES = [
  { id: 'earth', label: 'Gravity: Earth', x: 0, y: 1400 },
  { id: 'moon', label: 'Gravity: Moon', x: 0, y: 380 },
  { id: 'zero', label: 'Gravity: Zero-G', x: 0, y: 0 },
];

export function buildToolbar(callbacks) {
  const bar = document.getElementById('toolbar');
  bar.innerHTML = '';
  const brand = document.createElement('div');
  brand.className = 'brand';
  brand.innerHTML = '<span class="brand-mark">◈</span> TUMBLE YARD';
  bar.appendChild(brand);

  const tools = document.createElement('div');
  tools.className = 'tool-group';
  for (const tool of TOOLS) {
    const button = document.createElement('button');
    button.className = 'tool-btn';
    button.dataset.tool = tool.id;
    button.title = `${tool.label} (${tool.key}) — ${tool.hint}`;
    button.innerHTML = `<span class="tool-key">${tool.key}</span> ${tool.label}`;
    button.addEventListener('click', () => callbacks.onTool(tool.id));
    tools.appendChild(button);
  }
  bar.appendChild(tools);

  const actions = document.createElement('div');
  actions.className = 'tool-group actions';
  const pause = document.createElement('button');
  pause.className = 'tool-btn action-btn';
  pause.id = 'btn-pause';
  pause.title = 'Pause / resume (Space)';
  pause.textContent = '⏸ Pause';
  pause.addEventListener('click', callbacks.onPause);
  actions.appendChild(pause);
  const gravity = document.createElement('button');
  gravity.className = 'tool-btn action-btn';
  gravity.id = 'btn-gravity';
  gravity.title = 'Cycle gravity (G): Earth → Moon → Zero-G';
  gravity.textContent = 'Gravity: Earth';
  gravity.addEventListener('click', callbacks.onGravity);
  actions.appendChild(gravity);
  const clear = document.createElement('button');
  clear.className = 'tool-btn action-btn danger';
  clear.id = 'btn-clear';
  clear.title = 'Remove every part (C)';
  clear.textContent = 'Clear';
  clear.addEventListener('click', callbacks.onClear);
  actions.appendChild(clear);
  bar.appendChild(actions);
  return { pause, gravity, clear };
}

export function buildChallengeList(challenges, callbacks) {
  const list = document.getElementById('challenge-list');
  list.innerHTML = '';
  for (const challenge of challenges) {
    const button = document.createElement('button');
    button.className = 'challenge-btn';
    button.dataset.challenge = challenge.id;
    button.innerHTML = `<span class="challenge-name">${challenge.name}</span><span class="challenge-state">not started</span>`;
    button.addEventListener('click', () => callbacks.onChallenge(challenge.id));
    list.appendChild(button);
  }
}

// Mark the active tool button, and show its hint under the canvas.
export function setActiveTool(toolId) {
  for (const button of document.querySelectorAll('.tool-btn[data-tool]')) {
    button.classList.toggle('active', button.dataset.tool === toolId);
  }
  const tool = TOOLS.find((t) => t.id === toolId);
  const hint = document.getElementById('hint');
  if (hint && tool) hint.textContent = `${tool.label} — ${tool.hint}. Keys 1–8 switch tools, Space pauses, G gravity, C clears.`;
}

export function setPaused(paused) {
  const button = document.getElementById('btn-pause');
  if (button) button.textContent = paused ? '▶ Resume' : '⏸ Pause';
}

export function setGravityLabel(label) {
  const button = document.getElementById('btn-gravity');
  if (button) button.textContent = label;
}

export function setSceneTitle(title, goal) {
  const titleEl = document.getElementById('scene-title');
  if (titleEl) titleEl.textContent = title;
  const goalEl = document.getElementById('goal-text');
  if (goalEl) goalEl.textContent = goal;
}

// Parts, constraints and star counts in the sidebar stats row.
export function setStats(parts, links, stars, totalStars) {
  const el = document.getElementById('stats');
  if (el) el.textContent = `Parts: ${parts} · Links: ${links} · ★ ${stars}/${totalStars}`;
}

export function setChallengeState(challengeId, state, progress) {
  for (const button of document.querySelectorAll('.challenge-btn')) {
    const active = button.dataset.challenge === challengeId;
    button.classList.toggle('active', active);
    const stateEl = button.querySelector('.challenge-state');
    if (stateEl) stateEl.textContent = active ? (state ?? 'in progress') : 'not started';
    if (active && progress) {
      const goalEl = document.getElementById('goal-text');
      if (goalEl) goalEl.textContent = progress;
    }
  }
}

let toastTimer = null;

// A short message that floats over the canvas, then fades.
export function toast(message) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

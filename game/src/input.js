// input.js — mouse and keyboard for Tumble Yard.
//
// The canvas reports pointer positions in world coordinates; this module
// turns presses into tool actions and calls back into the game (main.js
// owns the world, so picking and spawning live there as hooks).
//
// Tools: grab, ball, box, plank, spring, rope, bomb, erase.
//   - grab: press a part to pick it up, drag it, release to drop it.
//   - ball / box: click to drop one at the cursor.
//   - plank: press and drag — length and angle follow the drag.
//   - spring / rope: click one part, then click a second part (or empty
//     space for a fixed anchor) to link them.
//   - bomb: click to detonate. erase: click a part to remove it.

export const TOOLS = [
  { id: 'grab', key: '1', label: 'Grab', hint: 'Drag parts around' },
  { id: 'ball', key: '2', label: 'Ball', hint: 'Click to drop a ball' },
  { id: 'box', key: '3', label: 'Box', hint: 'Click to drop a box' },
  { id: 'plank', key: '4', label: 'Plank', hint: 'Drag to set length + angle' },
  { id: 'spring', key: '5', label: 'Spring', hint: 'Click two parts to link' },
  { id: 'rope', key: '6', label: 'Rope', hint: 'Click two parts to tie' },
  { id: 'bomb', key: '7', label: 'Bomb', hint: 'Click to blow things up' },
  { id: 'erase', key: '8', label: 'Erase', hint: 'Click a part to remove it' },
];

export function createInput(canvas, hooks) {
  const input = {
    tool: 'grab',
    mouse: { x: 0, y: 0, down: false },
    // Where a plank drag started, or the first anchor of a link.
    dragStart: null,
    linkFrom: null,
    // True while the pointer is over the canvas.
    hover: false,
  };

  function toWorld(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  }

  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    const p = toWorld(event);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
    input.mouse.down = true;
    input.dragStart = p;
    if (input.tool === 'grab') {
      const body = hooks.pick(p.x, p.y);
      if (body) hooks.grabStart(body, p.x, p.y);
    } else if (input.tool === 'ball' || input.tool === 'box') {
      hooks.spawn(input.tool, p.x, p.y, 0);
    } else if (input.tool === 'bomb') {
      hooks.bomb(p.x, p.y);
    } else if (input.tool === 'erase') {
      const body = hooks.pick(p.x, p.y);
      if (body) hooks.erase(body);
    } else if (input.tool === 'spring' || input.tool === 'rope') {
      const body = hooks.pick(p.x, p.y);
      if (!input.linkFrom) {
        input.linkFrom = { body, x: p.x, y: p.y };
      } else {
        hooks.link(input.tool, input.linkFrom, { body, x: p.x, y: p.y });
        input.linkFrom = null;
      }
    }
  });

  canvas.addEventListener('pointermove', (event) => {
    const p = toWorld(event);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
    input.hover = true;
    if (input.mouse.down && input.tool === 'grab') {
      hooks.grabMove(p.x, p.y);
    }
  });

  function endPointer(event) {
    const p = toWorld(event);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
    if (input.mouse.down && input.tool === 'plank' && input.dragStart) {
      hooks.spawn('plank', input.dragStart.x, input.dragStart.y, 0, p);
    }
    if (input.tool === 'grab') hooks.grabEnd();
    input.mouse.down = false;
    input.dragStart = null;
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('pointerleave', () => {
    input.hover = false;
  });

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const tool = TOOLS.find((t) => t.key === event.key);
    if (tool) {
      input.setTool(tool.id);
      return;
    }
    if (event.code === 'Space') {
      event.preventDefault();
      hooks.togglePause();
    } else if (event.key === 'g' || event.key === 'G') {
      hooks.cycleGravity();
    } else if (event.key === 'c' || event.key === 'C') {
      hooks.clear();
    } else if (event.key === 'Escape') {
      input.linkFrom = null;
      input.setTool('grab');
    }
  });

  input.setTool = (id) => {
    input.tool = id;
    input.linkFrom = null;
    input.dragStart = null;
    hooks.toolChanged(id);
  };

  // What the renderer draws as a dashed preview under the cursor, or null.
  input.ghost = () => {
    if (!input.hover) return null;
    const { x, y } = input.mouse;
    if (input.tool === 'ball') return { kind: 'ball', x, y, r: 22 };
    if (input.tool === 'box') return { kind: 'box', x, y, w: 56, h: 48, angle: 0 };
    if (input.tool === 'bomb') return { kind: 'bomb', x, y, r: 130 };
    if (input.tool === 'plank' && input.mouse.down && input.dragStart) {
      const dx = x - input.dragStart.x;
      const dy = y - input.dragStart.y;
      const len = Math.max(50, Math.min(280, Math.hypot(dx, dy)));
      return {
        kind: 'plank',
        x: input.dragStart.x + (dx / (Math.hypot(dx, dy) || 1)) * (len / 2),
        y: input.dragStart.y + (dy / (Math.hypot(dx, dy) || 1)) * (len / 2),
        w: len,
        h: 14,
        angle: Math.atan2(dy, dx),
      };
    }
    if ((input.tool === 'spring' || input.tool === 'rope') && input.linkFrom) {
      return { kind: 'link', x, y, from: { x: input.linkFrom.x, y: input.linkFrom.y } };
    }
    return null;
  };

  return input;
}

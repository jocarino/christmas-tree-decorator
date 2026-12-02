import { SCENE, state, checkpoint } from './state.js';
import { catalog } from './catalog.js';
import { drawTree, getTreeGeom } from './scene/tree.js';
import { drawRoom, drawRoomGlow, drawSpots, ROOM_SPOTS } from './scene/room.js';

/** Transient UI state (not saved / not undoable). */
export const ui = {
  phase: 'tree',        // tree | find | decorate
  selectedId: null,
  hoverSpot: null,
  drawPathFor: null,    // item id whose path is being (re)drawn
  hideUI: false,        // true while taking a screenshot
  darkAmt: 0,
  listeners: new Set(), // called with (reason) when selection / items change
};
export const emit = (reason) => ui.listeners.forEach((f) => f(reason));

let canvas, ctx, view = { scale: 1, ox: 0, oy: 0, dpr: 1, init: false };
let geom = null;
let lastTreeKey = '';
let t0 = performance.now(), lastT = 0;

// ---------- geometry helpers ----------
export const getGeom = () => {
  const key = JSON.stringify(state.tree);
  if (key !== lastTreeKey || !geom) { geom = getTreeGeom(state.tree); lastTreeKey = key; }
  return geom;
};
export const typeOf = (item) => catalog.get(item.cat, item.type);

export function itemPos(item) {
  const g = getGeom(), type = typeOf(item);
  if (type?.snap === 'top') return { x: g.cx, y: g.topY };
  if (type?.snap === 'base') return { x: g.cx, y: g.floorY ?? g.baseY + 60 };
  if (item.anchor === 'floor') return { x: item.x, y: item.y };
  return { x: g.cx + item.u * g.width / 2, y: g.topY + item.v * g.height };
}

function setItemPos(item, x, y) {
  const g = getGeom();
  if (item.anchor === 'floor') { item.x = x; item.y = y; }
  else { item.u = (x - g.cx) / (g.width / 2); item.v = (y - g.topY) / g.height; }
}

export function strandPath(item) {
  const g = getGeom(), pts = [];
  if (item.mode === 'path' && item.points?.length > 1) {
    for (const p of item.points) pts.push({ x: g.cx + p.u * g.width / 2, y: g.topY + p.v * g.height, z: 1 });
  } else {
    const turns = item.opts.turns ?? 5, from = item.opts.from ?? 0.08, to = item.opts.to ?? 0.97;
    const n = Math.max(60, Math.round(turns * 80));
    for (let i = 0; i <= n; i++) {
      const s = i / n, v = from + (to - from) * s, a = s * turns * Math.PI * 2;
      const hw = g.halfWidthAt(v) * 0.9;
      pts.push({ x: g.cx + Math.sin(a) * hw, y: g.topY + v * g.height + Math.cos(a) * hw * 0.14, z: Math.cos(a) });
    }
  }
  let s = 0;
  pts.forEach((p, i) => { if (i) s += Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y); p.s = s; });
  return pts;
}

export function resample(path, spacing) {
  const out = [];
  if (path.length < 2) return out;
  const total = path[path.length - 1].s;
  let j = 1;
  for (let d = 0; d <= total; d += spacing) {
    while (j < path.length - 1 && path[j].s < d) j++;
    const a = path[j - 1], b = path[j], k = b.s === a.s ? 0 : (d - a.s) / (b.s - a.s);
    out.push({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k, s: d });
  }
  return out;
}

const imgCache = new Map();
export function getImage(url) {
  if (!url) return null;
  let img = imgCache.get(url);
  if (!img) { img = new Image(); img.src = url; imgCache.set(url, img); }
  return img.complete && img.naturalWidth ? img : null;
}

// ---------- item operations ----------
export function selected() { return state.items.find((i) => i.id === ui.selectedId) || null; }
export function select(id) { ui.selectedId = id; ui.drawPathFor = null; emit('select'); }

/** Place a catalogue type at scene coords. Returns the item or an error string. */
export function placeItem(type, x, y) {
  const g = getGeom();
  const item = {
    id: state.nextId, cat: type.category, type: type.id, kind: type.kind || 'point',
    anchor: type.anchor || 'tree', rot: 0, scale: 1, size: type.size || 26,
    opts: structuredClone(type.opts || {}),
  };
  if (item.kind === 'strand') { item.mode = 'spiral'; item.points = []; }
  else if (!type.snap && item.anchor === 'tree' && !g.contains(x, y)) return 'Drop it onto the tree branches!';
  checkpoint();
  state.nextId++;
  if (type.unique) state.items = state.items.filter((i) => !(i.cat === type.category && typeOf(i)?.unique && typeOf(i)?.snap === type.snap));
  setItemPos(item, x, y);
  state.items.push(item);
  select(item.id);
  emit('items');
  return item;
}

/** Random spot on the foliage, for click-to-place. */
export function randomTreePoint() {
  const g = getGeom();
  for (let i = 0; i < 200; i++) {
    const v = 0.15 + Math.random() * 0.8, hw = g.halfWidthAt(v) * 0.8;
    const x = g.cx + (Math.random() * 2 - 1) * hw, y = g.topY + v * g.height;
    if (g.contains(x, y)) return { x, y };
  }
  return { x: g.cx, y: g.topY + g.height * 0.6 };
}

export function deleteSelected() {
  const it = selected();
  if (!it) return;
  checkpoint();
  state.items = state.items.filter((i) => i !== it);
  select(null);
  emit('items');
}

export function duplicateSelected() {
  const it = selected();
  if (!it) return;
  checkpoint();
  const copy = structuredClone(it);
  copy.id = state.nextId++;
  if (copy.kind === 'point' && !typeOf(copy)?.snap) {
    const p = itemPos(it);
    setItemPos(copy, p.x + 30, p.y + 20);
  }
  state.items.push(copy);
  select(copy.id);
  emit('items');
}

export function bringToFront() {
  const it = selected();
  if (!it) return;
  checkpoint();
  state.items = [...state.items.filter((i) => i !== it), it];
  emit('items');
}

// ---------- hit testing ----------
function hitItem(x, y) {
  for (let i = state.items.length - 1; i >= 0; i--) {
    const it = state.items[i];
    if (it.kind === 'strand') {
      if (resample(strandPath(it), 6).some((p) => Math.hypot(p.x - x, p.y - y) < 12)) return it;
    } else {
      const p = itemPos(it);
      if (Math.hypot(p.x - x, p.y - y) < it.size * it.scale * 1.1 + 4) return it;
    }
  }
  return null;
}
const hitSpot = (x, y) => ROOM_SPOTS.find((s) => x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h) || null;

function handles(it) {
  const p = itemPos(it), r = it.size * it.scale + 14;
  return {
    rotate: { x: p.x + Math.sin(it.rot) * r, y: p.y - Math.cos(it.rot) * r },
    scale: { x: p.x + Math.cos(Math.PI / 4 + it.rot) * r, y: p.y + Math.sin(Math.PI / 4 + it.rot) * r },
  };
}

// ---------- coordinate transforms ----------
export function toScene(clientX, clientY) {
  const r = canvas.getBoundingClientRect();
  return { x: (clientX - r.left - view.ox) / view.scale, y: (clientY - r.top - view.oy) / view.scale };
}
export function toClient(x, y) {
  const r = canvas.getBoundingClientRect();
  return { x: r.left + view.ox + x * view.scale, y: r.top + view.oy + y * view.scale };
}

// ---------- rendering ----------
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(canvas.clientWidth * dpr); canvas.height = Math.round(canvas.clientHeight * dpr);
  view.dpr = dpr;
}

// Per-phase camera: fit the interesting part of the scene into the screen area not covered by panels.
const FOCUS = { tree: [330, 40, 1270, 900], find: [0, 0, 1600, 1000], decorate: [380, 40, 1220, 900] };
function targetView() {
  const w = canvas.clientWidth, h = canvas.clientHeight, side = w > 900 ? 310 : 250;
  const free = ui.phase === 'find' ? [side, 64, w, h] : ui.phase === 'decorate' ? [side, 64, w - 10, h - 170] : [side, 64, w, h];
  const [fx0, fy0, fx1, fy1] = FOCUS[ui.phase];
  const fw = free[2] - free[0], fh = free[3] - free[1];
  const scale = ui.phase === 'find' ? Math.max(w / SCENE.w, h / SCENE.h) * 0.98 : Math.min(fw / (fx1 - fx0), fh / (fy1 - fy0));
  const cx = ui.phase === 'find' ? w / 2 + side / 2 - 40 : free[0] + fw / 2, cy = free[1] + fh / 2;
  return { scale, ox: cx - ((fx0 + fx1) / 2) * scale, oy: cy - ((fy0 + fy1) / 2) * scale };
}
function updateView(dt) {
  const tv = targetView(), k = view.init ? Math.min(1, dt * 5) : 1;
  for (const key of ['scale', 'ox', 'oy']) view[key] += (tv[key] - view[key]) * k;
  view.init = true;
}

function drawPoint(it, env) {
  const type = typeOf(it);
  if (!type) return;
  const p = itemPos(it);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(it.rot);
  ctx.scale(it.scale, it.scale);
  try { type.draw(ctx, it, env); } catch (e) { console.error(e); }
  ctx.restore();
}
function drawStrand(it, env) {
  const type = typeOf(it);
  if (!type) return;
  ctx.save();
  try { type.draw(ctx, it, env); } catch (e) { console.error(e); }
  ctx.restore();
}

export function render() {
  const now = performance.now(), t = (now - t0) / 1000, dt = Math.min(0.1, t - lastT);
  lastT = t;
  ui.darkAmt += ((state.dark ? 1 : 0) - ui.darkAmt) * Math.min(1, dt * 4);
  updateView(dt);
  const g = getGeom();
  const env = {
    t, dt, dark: ui.darkAmt, tree: state.tree, geom: g, pass: 'front', phase: ui.phase,
    selected: ui.selectedId, getImage, strandPath, resample,
    spots: state.spots, hoverSpot: ui.hoverSpot,
    nextSpot: ROOM_SPOTS.find((s) => !state.spots[s.id])?.id ?? null,
  };
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#1a0f0a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(view.dpr * view.scale, 0, 0, view.dpr * view.scale, view.dpr * view.ox, view.dpr * view.oy);

  const items = state.items;
  const isUnder = (i) => typeOf(i)?.layer === 'under';
  drawRoom(ctx, env);
  for (const it of items) if (isUnder(it)) (it.kind === 'strand' ? drawStrand : drawPoint)(it, env);
  ctx.save(); drawTree(ctx, state.tree, env); ctx.restore();
  env.pass = 'back';
  for (const it of items) if (it.kind === 'strand' && !isUnder(it)) drawStrand(it, env);
  env.pass = 'front';
  for (const it of items) if (it.kind !== 'strand' && !isUnder(it)) drawPoint(it, env);
  for (const it of items) if (it.kind === 'strand' && !isUnder(it)) drawStrand(it, env);

  if (ui.darkAmt > 0.01) {
    ctx.fillStyle = `rgba(6, 8, 28, ${0.74 * ui.darkAmt})`;
    ctx.fillRect(-50, -50, SCENE.w + 100, SCENE.h + 100);
    env.pass = 'glow';
    ctx.save(); drawRoomGlow?.(ctx, env); ctx.restore();
    for (const it of items) if (typeOf(it)?.glow) (it.kind === 'strand' ? drawStrand : drawPoint)(it, env);
  }
  env.pass = 'front';
  if (!ui.hideUI) {
    ctx.save(); drawSpots(ctx, env); ctx.restore();
    drawSelection(env);
    if (drag?.mode === 'path') drawPathPreview();
  }
}

function drawSelection(env) {
  const it = selected();
  if (!it) return;
  ctx.save();
  ctx.setLineDash([6, 5]);
  ctx.lineDashOffset = -env.t * 20;
  ctx.strokeStyle = '#ffe9a8';
  ctx.lineWidth = 2;
  if (it.kind === 'strand') {
    const pts = strandPath(it);
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
  } else {
    const p = itemPos(it), r = it.size * it.scale + 6;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    const h = handles(it);
    for (const [k, hp] of Object.entries(h)) {
      ctx.fillStyle = k === 'rotate' ? '#7fd1ff' : '#ffd34d';
      ctx.beginPath(); ctx.arc(hp.x, hp.y, 7, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#3b2a1a'; ctx.stroke();
    }
  }
  ctx.restore();
}

function drawPathPreview() {
  ctx.save();
  ctx.strokeStyle = 'rgba(255,240,180,0.9)';
  ctx.lineWidth = 3;
  ctx.setLineDash([4, 6]);
  ctx.beginPath();
  drag.points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.stroke();
  ctx.restore();
}

// ---------- canvas input ----------
let drag = null;
let onSpotClick = () => {};
let toast = () => {};

function pointerDown(e) {
  if (e.button !== 0) return;
  const { x, y } = toScene(e.clientX, e.clientY);
  const it = selected();
  if (ui.drawPathFor) {
    drag = { mode: 'path', points: [{ x, y }] };
    canvas.setPointerCapture(e.pointerId);
    return;
  }
  if (it && it.kind !== 'strand') {
    const h = handles(it);
    for (const k of ['rotate', 'scale']) {
      if (Math.hypot(h[k].x - x, h[k].y - y) < 11) {
        checkpoint();
        drag = { mode: k, item: it };
        canvas.setPointerCapture(e.pointerId);
        return;
      }
    }
  }
  const hit = ui.phase === 'find' ? null : hitItem(x, y);
  if (hit) {
    select(hit.id);
    if (hit.kind !== 'strand' && !typeOf(hit)?.snap) {
      const p = itemPos(hit);
      drag = { mode: 'move', item: hit, dx: p.x - x, dy: p.y - y, start: { ...p }, moved: false };
      canvas.setPointerCapture(e.pointerId);
    }
    return;
  }
  const spot = hitSpot(x, y);
  if (spot) { onSpotClick(spot); return; }
  select(null);
}

function pointerMove(e) {
  const { x, y } = toScene(e.clientX, e.clientY);
  if (!drag) {
    const spot = hitSpot(x, y);
    ui.hoverSpot = spot?.id ?? null;
    const it = ui.phase === 'find' ? null : hitItem(x, y);
    canvas.style.cursor = ui.drawPathFor ? 'crosshair' : it ? 'grab' : spot ? 'pointer' : 'default';
    return;
  }
  const it = drag.item;
  if (drag.mode === 'path') {
    const last = drag.points[drag.points.length - 1];
    if (Math.hypot(last.x - x, last.y - y) > 6) drag.points.push({ x, y });
  } else if (drag.mode === 'move') {
    if (!drag.moved) { checkpoint(); drag.moved = true; }
    setItemPos(it, x + drag.dx, y + drag.dy);
    canvas.style.cursor = 'grabbing';
  } else {
    const p = itemPos(it);
    if (drag.mode === 'rotate') it.rot = Math.atan2(x - p.x, -(y - p.y));
    else it.scale = Math.max(0.3, Math.min(4, (Math.hypot(x - p.x, y - p.y) - 14) / it.size));
    emit('transform');
  }
}

function pointerUp() {
  if (!drag) return;
  const d = drag;
  drag = null;
  if (d.mode === 'path') {
    const it = selected();
    if (it && d.points.length > 2) {
      checkpoint();
      const g = getGeom();
      it.mode = 'path';
      it.points = d.points.map((p) => ({ u: (p.x - g.cx) / (g.width / 2), v: (p.y - g.topY) / g.height }));
      toast('Strand redrawn along your path ✨');
    }
    ui.drawPathFor = null;
    emit('items');
  } else if (d.mode === 'move' && d.moved) {
    const p = itemPos(d.item);
    if (d.item.anchor === 'tree' && !getGeom().contains(p.x, p.y)) {
      setItemPos(d.item, d.start.x, d.start.y);
      toast('That has to hang on the tree!');
    }
    emit('items');
  } else emit('items');
}

function wheel(e) {
  const it = selected();
  if (!it || it.kind === 'strand') return;
  e.preventDefault();
  checkpoint();
  it.scale = Math.max(0.3, Math.min(4, it.scale * (e.deltaY < 0 ? 1.08 : 1 / 1.08)));
  emit('transform');
}

export function initEngine(el, hooks) {
  canvas = el;
  ctx = canvas.getContext('2d');
  onSpotClick = hooks.onSpotClick;
  toast = hooks.toast;
  resize();
  window.addEventListener('resize', resize);
  canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerup', pointerUp);
  canvas.addEventListener('pointercancel', pointerUp);
  canvas.addEventListener('wheel', wheel, { passive: false });
  const loop = () => { render(); requestAnimationFrame(loop); };
  loop();
}

export function screenshot() {
  ui.hideUI = true;
  render();
  const url = canvas.toDataURL('image/png');
  ui.hideUI = false;
  return url;
}

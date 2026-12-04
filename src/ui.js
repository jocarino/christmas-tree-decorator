import { state, CATEGORIES, checkpoint, dropCheckpoint, undo, reset, save, load } from './state.js';
import { catalog } from './catalog.js';
import { TREE_TYPES, POTS } from './scene/tree3d.js';
import { LOCATIONS, spotsFor } from './scene/room3d.js';

const spots = () => spotsFor(state.location);
import { openBox, trapPage } from './ui/boxes.js';
import { ico, HOLLY } from './ui/icons.js';
import { jingles } from './ui/jingles.js';
import {
  ui, emit, selected, select, placeItem, randomPoint, deleteSelected, duplicateSelected, typeOf, screenshot, setPeople,
} from './engine.js';
import { GROUP_POSES } from './scene/people3d.js';
import { PATTERNS } from './deco/lights.js';

const $ = (s, r = document) => r.querySelector(s);
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter((k) => k != null));
  return el;
};
const raw = (html) => { const s = h('span'); s.innerHTML = html; return s.firstChild; };
const catLabel = (id) => CATEGORIES.find((c) => c.id === id)?.label ?? id;
// sliders paint their kraft fill from --p (WebKit has no progress pseudo-element)
const fill = (el) => el.style.setProperty('--p', ((el.value - (+el.min || 0)) / ((+el.max || 100) - (+el.min || 0))) * 100 + '%');
const fillAll = (root) => root.querySelectorAll('input[type=range]').forEach(fill);

// ---------- toasts ----------
export function toast(msg) {
  const el = h('div', { class: 'toast' }, msg);
  $('#toasts').append(el);
  setTimeout(() => el.classList.add('out'), 2600);
  setTimeout(() => el.remove(), 3200);
}

// Coalesce a burst of `input` events (slider drags) into one undo step.
let pending = false;
const beginEdit = () => { if (!pending) { checkpoint(); pending = true; } };
const endEdit = () => { pending = false; };
// a re-render or undo can remove a control mid-edit (no 'change' fires): the next edit must start its own undo step

// ---------- phases ----------
export function setPhase(p) {
  ui.phase = p;
  document.body.dataset.phase = p;
  document.querySelectorAll('.phase-tab').forEach((b) => { b.classList.toggle('active', b.dataset.phase === p); if (b.dataset.phase === p) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
  if (p !== 'decorate') select(null);
  renderSide();
  if (p === 'find' && !introSeen && !spots().some((s) => state.spots[s.id])) { introSeen = true; introNote(); }
}

/** Re-rendering replaces controls: put keyboard focus back on the same one (or `fallback`) if it was inside `root`. */
function keepFocus(root, render, fallback) {
  const f = document.activeElement, had = root?.contains(f) && f !== document.body;
  const attr = had && ['data-tree-type', 'data-location', 'data-tree', 'data-type', 'data-cat', 'data-testid', 'aria-label'].find((a) => f.hasAttribute(a));
  const sel = attr && `[${attr}="${CSS.escape(f.getAttribute(attr))}"]`;
  render();
  if (had) (sel && document.querySelector(sel) || fallback && document.querySelector(fallback))?.focus();
}

function renderSide() {
  const side = $('#side');
  keepFocus(side, () => {
    side.replaceChildren(...(ui.phase === 'tree' ? treePanel() : ui.phase === 'find' ? findPanel() : decoratePanel()));
    fillAll(side);
  }, '[data-testid=to-decorate]'); // e.g. the hint button is gone after the last hint
}

function slider(label, key, min, max, step, obj, onchange) {
  const val = h('span', { class: 'val' }, String(Math.round(obj[key] * 100)) + '%');
  const input = h('input', {
    type: 'range', min, max, step, value: obj[key], 'data-tree': key,
    oninput: (e) => { beginEdit(); obj[key] = +e.target.value; val.textContent = Math.round(obj[key] * 100) + '%'; onchange?.(); },
    onchange: endEdit,
  });
  return h('label', { class: 'field' }, h('span', {}, label, val), input);
}

/** A colour swatch with its label beside it. */
function colorField(label, value, attrs, set) {
  const input = h('input', {
    type: 'color', value, ...attrs,
    oninput: (e) => { beginEdit(); set(e.target.value); }, onchange: endEdit,
  });
  return h('label', { class: 'field colorfield' }, input, h('span', {}, label));
}

function treePanel() {
  const tr = state.tree;
  const types = h('div', { class: 'tree-types' }, TREE_TYPES.map((tt) =>
    h('button', {
      class: 'chip' + (tr.type === tt.id ? ' active' : ''), 'data-tree-type': tt.id, 'aria-pressed': String(tr.type === tt.id),
      onclick: () => { checkpoint(); Object.assign(tr, { type: tt.id }, tt.defaults); renderSide(); },
    }, tt.name)));
  const places = h('div', { class: 'tree-types' }, LOCATIONS.map((l) =>
    h('button', {
      class: 'chip' + (state.location === l.id ? ' active' : ''), 'data-location': l.id, 'aria-pressed': String(state.location === l.id),
      onclick: () => { state.location = l.id; lastQuip = null; renderSide(); },
    }, l.name)));
  const swatches = ['#2f6b3a', '#1f4d2c', '#4f7f5a', '#7fa38a', '#f4f7f6', '#c9d3db', '#e8a1c4', '#3a6fd8', '#c73a3a', '#d4af37', '#222222', '#8e5bd6'];
  const marks = (c) => document.querySelectorAll('#side .swatch').forEach((b) => b.classList.toggle('on', b.dataset.c === c));
  const color = h('input', {
    type: 'color', value: tr.color, 'data-tree': 'color', 'aria-label': 'Custom colour', title: 'Custom colour',
    oninput: (e) => { beginEdit(); tr.color = e.target.value; marks(null); }, onchange: endEdit,
  });
  return [
    h('span', { class: 'eyebrow' }, 'Step 1'),
    h('h2', {}, 'Choose your tree & place'),
    h('p', { class: 'muted' }, 'Pick where it stands, then pick a tree and shape it. Changes show live; drag to look around.'),
    h('div', { class: 'field' }, h('span', {}, 'Place'), places),
    h('div', { class: 'field' }, h('span', {}, 'Tree'), types),
    h('div', { class: 'grid2' },
      slider('Height', 'height', 0.35, 1, 0.01, tr),
      slider('Width', 'width', 0.35, 1, 0.01, tr),
      slider('Bushiness', 'density', 0, 1, 0.01, tr),
      slider('Snow', 'snow', 0, 1, 0.01, tr)),
    h('div', { class: 'field' }, h('span', {}, 'Colour'),
      h('div', { class: 'swatches' }, color, swatches.map((c) =>
        h('button', { class: 'swatch' + (tr.color === c ? ' on' : ''), style: `background:${c}`, title: c, 'aria-label': 'Tree colour ' + c, 'data-c': c, onclick: () => { checkpoint(); tr.color = c; color.value = c; marks(c); } })))),
    h('div', { class: 'row2' },
      h('label', { class: 'field' }, h('span', {}, 'Pot / stand'),
        h('select', {
          'data-tree': 'pot',
          onchange: (e) => { checkpoint(); tr.pot = e.target.value; const p = POTS.find((x) => x.id === tr.pot); if (p?.defaultColor) tr.potColor = p.defaultColor; renderSide(); },
        }, POTS.map((p) => h('option', { value: p.id, selected: p.id === tr.pot }, p.name)))),
      colorField('Pot colour', tr.potColor, { 'data-tree': 'potColor' }, (v) => { tr.potColor = v; })),
    h('button', { class: 'primary', 'data-testid': 'to-find', onclick: () => setPhase('find') }, 'Next: find the decorations', ico('arrow')),
  ];
}

// ---------- find: Jingles the naughty elf ----------
const HINT_AFTER = 40_000; // each 40 s stuck on one riddle reveals the next hint step
let hintSpot = null, hintLevel = 0, hintTimer = 0, hintTimerKey = null, introSeen = false, lastQuip = null;
const setHint = (lvl) => { hintLevel = lvl; ui.pointAt = lvl >= 2; renderSide(); };

/** Shows one of the elf's cards over the room; resolves when its button (`go`) is pressed. */
function elfDialog(card, go) {
  return new Promise((resolve) => {
    const root = $('#modal-root'), release = trapPage();
    const done = () => { root.replaceChildren(); release(); resolve(); };
    go.addEventListener('click', done);
    root.replaceChildren(h('div', { class: 'bx-backdrop', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'elf-title',
      onkeydown: (e) => { if (e.key === 'Escape') done(); } }, card));
    go.focus();
  });
}

// Intro: a note with Jingles peeking over its top edge
function introNote() {
  const go = h('button', { class: 'primary', 'data-testid': 'elf-intro-go' }, 'Let\'s find them!');
  return elfDialog(h('div', { class: 'elf-note big peek', 'data-testid': 'elf-intro' }, raw(jingles('wink', 'peek')),
    h('h2', { id: 'elf-title' }, 'Ho ho HOLD ON!'),
    h('p', {}, 'Did you think decorating would be ', h('span', { class: 'scribble' }, 'EASY'), '? Pfft. While you were busy picking a tree, I tiptoed round and hid every single box. Lights, baubles, the lot. Hee hee!'),
    h('p', {}, 'I\'m not TOTALLY mean. I left you riddles. Solve one, find the box, get the next. Five boxes, five riddles. Ready?'),
    h('div', { class: 'elf-foot' }, h('span', { class: 'naughty-stamp' }, 'Naughty List · 247 yrs running'), h('span', { class: 'elf-sign' }, 'Jingles')),
    go), go);
}

// Finale: his wanted poster, stamped CAUGHT
function finaleNote() {
  const go = h('button', { class: 'primary', 'data-testid': 'elf-finale-go' }, 'Let\'s decorate!', ico('arrow'));
  return elfDialog(h('div', { class: 'wanted', 'data-testid': 'elf-finale' },
    h('p', { class: 'wanted-head' }, 'Wanted'),
    h('p', { class: 'wanted-sub' }, 'for crimes against Christmas'),
    h('div', { class: 'mugshot' }, raw(jingles('sulk')), h('span', { class: 'placard' }, 'N-247')),
    h('h2', { id: 'elf-title' }, 'You caught Jingles!'),
    h('ul', { class: 'charges' }, ['Hid 5 boxes of decorations', 'Left riddles instead of an apology', 'Licked every candy cane (unproven)'].map((t) => h('li', {}, t))),
    h('p', { class: 'elf-quip' }, '“…Fine. Go make that tree gorgeous. I\'ll be watching. Merry Christmas, I guess.”'),
    h('span', { class: 'caught-stamp', 'aria-hidden': 'true' }, 'Caught'),
    go), go);
}

// Clicking empty room while hunting makes him cackle for a moment
const TAUNTS = ['Nope! Cold! FREEZING!', 'Ha! Not there.', 'Warmer… no wait, colder. Hee hee!', 'You call that searching?'];
let taunt = null, tauntTimer = 0;
export function onMiss() {
  if (ui.phase !== 'find' || spots().every((s) => state.spots[s.id])) return;
  taunt = TAUNTS[Math.floor(Math.random() * TAUNTS.length)];
  clearTimeout(tauntTimer);
  tauntTimer = setTimeout(() => { taunt = null; if (ui.phase === 'find') refreshQuip(); }, 2500);
  refreshQuip();
}

/** Swap just the elf's face and quip (a full re-render would replay the note's animations and drop focus). */
function refreshQuip() {
  const card = $('[data-testid=clue-card]');
  if (!card) { renderSide(); return; }
  card.firstElementChild.replaceWith(raw(jingles(elfMood(), 'peek')));
  const q = taunt ?? lastQuip;
  let el = $('[data-testid=elf-quip]', card);
  if (q && !el) { el = h('p', { class: 'elf-quip', 'data-testid': 'elf-quip' }); card.firstElementChild.after(el); }
  if (el) { if (q) el.textContent = `“${q}”`; else el.remove(); }
}
const elfMood = () => (taunt ? 'laugh' : hintLevel ? 'grumpy' : lastQuip ? 'shocked' : 'smug');

function findPanel() {
  const next = spots().find((s) => !state.spots[s.id]);
  const found = spots().filter((s) => state.spots[s.id]).length;
  if (next?.id !== hintSpot) { hintSpot = next?.id; hintLevel = 0; ui.pointAt = false; }
  const timerKey = next ? next.id + '|' + hintLevel : null;
  if (timerKey !== hintTimerKey) { // other re-renders (taunts, focus…) mustn't keep pushing the auto-hint back
    hintTimerKey = timerKey;
    clearTimeout(hintTimer);
    if (next && hintLevel < 2) hintTimer = setTimeout(() => { hintTimerKey = null; if (ui.phase === 'find') setHint(hintLevel + 1); }, HINT_AFTER);
  }
  const stub = h('div', { class: 'stub' },
    h('ul', { class: 'pips', 'aria-hidden': 'true' }, spots().map((s) => h('li', { class: 'pip' + (state.spots[s.id] ? ' got' : '') }))),
    h('span', {}, `${found} of ${spots().length} found`));
  const mood = elfMood();
  const quip = taunt ?? lastQuip;
  return [
    next
      ? h('div', { class: 'elf-note clue', 'data-testid': 'clue-card' }, raw(jingles(mood, 'peek')),
        quip ? h('p', { class: 'elf-quip', 'data-testid': 'elf-quip' }, `“${quip}”`) : null,
        h('div', {}, h('span', { class: 'eyebrow', style: 'display:inline' }, `Clue ${found + 1} of ${spots().length}`), h('span', { class: 'stamp' }, catLabel(next.category))),
        h('p', { class: 'elf-riddle', 'data-testid': 'hint' }, next.hint),
        h('p', { class: 'elf-sign' }, 'Jingles'),
        hintLevel >= 1 ? h('p', { class: 'elf-nudge', 'data-testid': 'nudge' }, h('b', {}, 'Hint'), next.nudge) : null,
        hintLevel >= 2 ? h('p', { class: 'elf-nudge' }, h('b', {}, 'Fine'), 'Oh, alright… follow the glowing arrow.') : null,
        hintLevel < 2 ? h('button', { class: 'elf-help', 'data-testid': 'need-hint', onclick: () => setHint(hintLevel + 1) },
          ico('help'), hintLevel ? 'Still stuck? Show me' : 'Need a hint?') : null,
        stub)
      : h('div', { class: 'elf-note' }, raw(HOLLY), h('p', { class: 'elf-riddle' }, 'You found every box! Time to decorate.'), stub),
    h('button', { class: found ? 'primary' : '', 'data-testid': 'to-decorate', onclick: () => setPhase('decorate') }, 'Next: decorate', ico('arrow')),
  ];
}

function decoratePanel() {
  return [
    h('span', { class: 'eyebrow' }, 'Step 3'),
    h('h2', {}, 'Decorate'),
    h('ul', { class: 'tips' },
      h('li', {}, 'Drag from the tray onto the tree, or click to hang it anywhere.'),
      h('li', {}, 'Drag the room to walk round; scroll to zoom.'),
      h('li', {}, 'Select a decoration to move it, resize it with the wheel, or change it on the right. Lights can follow a path you draw.'),
      h('li', {}, h('span', {}, h('kbd', {}, 'Del'), ' removes, ', h('kbd', {}, 'Ctrl Z'), ' undoes.')),
      h('li', {}, 'Turn the room lights off to see the lights shine.')),
    h('label', { class: 'field' }, h('span', {}, 'All lights pattern'),
      h('select', {
        'data-testid': 'all-pattern',
        onchange: (e) => {
          if (!e.target.value) return;
          checkpoint();
          state.items.filter((i) => i.cat === 'lights').forEach((i) => (i.opts.pattern = e.target.value));
          emit('items');
          toast('All lights set to ' + e.target.selectedOptions[0].textContent);
        },
      }, h('option', { value: '' }, 'Choose…'), PATTERNS.map((p) => h('option', { value: p.id }, p.name)))),
  ];
}

// ---------- tray ----------
let trayCat = 'baubles';
const thumbs = [];

function renderTray() { keepFocus($('#tray'), drawTray); }
function drawTray() {
  const tabs = $('#tray-tabs');
  tabs.replaceChildren(...CATEGORIES.map((c) =>
    h('button', {
      class: 'tray-tab' + (c.id === trayCat ? ' active' : '') + (state.unlocked[c.id] ? '' : ' locked'),
      'data-cat': c.id, 'aria-pressed': String(c.id === trayCat), onclick: () => { trayCat = c.id; renderTray(); },
    }, ico(state.unlocked[c.id] ? c.id : 'lock'), c.label)));
  const grid = $('#tray-grid');
  thumbs.length = 0;
  grid.classList.toggle('locked', !state.unlocked[trayCat]);
  if (!state.unlocked[trayCat]) {
    const spot = spots().find((s) => s.category === trayCat);
    grid.replaceChildren(h('div', { class: 'locked-msg' }, ico(trayCat),
      h('span', {}, h('b', {}, 'This box hasn\'t been found yet'), h('span', {}, spot ? spot.hint : '')),
      h('button', { class: 'primary', onclick: () => setPhase('find') }, ico('search'), 'Go searching')));
    return;
  }
  grid.replaceChildren(...catalog.inCategory(trayCat).map((type) => {
    const cv = h('canvas', { width: 128, height: 128 });
    thumbs.push({ cv, type });
    const el = h('div', { class: 'thumb', role: 'button', tabindex: 0, 'aria-label': type.name, 'data-testid': 'tray-item', 'data-cat': type.category, 'data-type': type.id }, cv, h('span', { 'aria-hidden': 'true' }, type.name));
    el.addEventListener('pointerdown', (e) => startTrayDrag(e, type));
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); report(placeItem(type, randomPoint(type)), type); } });
    return el;
  }));
  drawThumbs(0);
}

function drawThumbs(t) {
  const tray = $('#tray-grid').getBoundingClientRect();
  for (const { cv, type } of thumbs) {
    if (t) { const r = cv.getBoundingClientRect(); if (r.right < tray.left || r.left > tray.right) continue; } // scrolled out of view
    const c = cv.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, 128, 128);
    c.translate(64, 64);
    try { type.icon ? type.icon(c, 104, t) : null; } catch (e) { console.error(e); }
  }
}

function startTrayDrag(e, type) {
  if (e.button !== 0) return;
  if (e.pointerType === 'mouse') e.preventDefault(); // on touch, let the browser pan the tray sideways (touch-action: pan-x)
  const sx = e.clientX, sy = e.clientY;
  let ghost = null;
  const move = (ev) => {
    if (!ghost && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 6) {
      ghost = h('canvas', { class: 'ghost', width: 96, height: 96 });
      const c = ghost.getContext('2d'); c.translate(48, 48);
      try { type.icon?.(c, 80, 0); } catch {}
      document.body.append(ghost);
    }
    if (ghost) { ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px'; }
  };
  const up = (ev) => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', up);
    if (ev.type === 'pointercancel') { ghost?.remove(); return; } // e.g. the tray took a sideways swipe as a scroll
    if (!ghost) { // plain click: hang it somewhere sensible
      report(placeItem(type, randomPoint(type)), type);
      return;
    }
    ghost.remove();
    const target = document.elementFromPoint(ev.clientX, ev.clientY);
    if (target?.id !== 'scene') return;
    report(placeItem(type, { clientX: ev.clientX, clientY: ev.clientY }), type);
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
}

function report(res, type) {
  if (typeof res === 'string') toast(res);
  else if (type.kind === 'strand') toast(`${type.name} wrapped around the tree`);
}

// ---------- inspector ----------
function renderInspector() {
  const box = $('#inspector');
  const it = selected();
  if (!it || ui.phase === 'find') { box.hidden = true; box.replaceChildren(); return; }
  const type = typeOf(it);
  box.hidden = false;
  const fields = [];
  if (it.kind !== 'strand') {
    fields.push(
      h('label', { class: 'field' }, h('span', {}, 'Size', h('span', { class: 'val', 'data-val': 'scale' })), h('input', {
        type: 'range', min: 0.3, max: 4, step: 0.01, value: it.scale, 'data-opt': 'scale',
        oninput: (e) => { beginEdit(); it.scale = +e.target.value; syncTransform(); }, onchange: endEdit,
      })),
      h('label', { class: 'field' }, h('span', {}, 'Rotation', h('span', { class: 'val', 'data-val': 'rot' })), h('input', {
        type: 'range', min: -180, max: 180, step: 1, value: Math.round(it.rot * 180 / Math.PI), 'data-opt': 'rot',
        oninput: (e) => { beginEdit(); it.rot = +e.target.value * Math.PI / 180; syncTransform(); }, onchange: endEdit,
      })));
  }
  for (const o of type.options || []) fields.push(optionField(it, o));
  if (it.kind === 'strand') {
    fields.push(h('div', { class: 'row' },
      h('button', { 'data-testid': 'draw-path', onclick: () => { ui.drawPathFor = it.id; toast('Now drag across the tree to draw the strand path'); } }, 'Draw path'),
      h('button', { onclick: () => { checkpoint(); it.mode = 'spiral'; it.points = []; } }, 'Spiral')));
  }
  box.replaceChildren(
    h('div', { class: 'insp-head' }, h('span', { class: 'cup' }, iconCanvas(type)), h('b', {}, type.name, h('small', {}, catLabel(type.category))),
      h('button', { class: 'x', title: 'Deselect', 'aria-label': 'Deselect', onclick: () => select(null) }, ico('x'))),
    ...fields,
    h('div', { class: 'row insp-actions' },
      h('button', { onclick: duplicateSelected, title: 'Duplicate' }, ico('copy'), 'Copy'),
      h('button', { class: 'danger', 'data-testid': 'delete', onclick: deleteSelected }, ico('trash'), 'Delete')),
  );
  fillAll(box);
  syncTransform();
}

/** The item's own tray icon, still, for the inspector's velvet cup. */
function iconCanvas(type) {
  const cv = h('canvas', { width: 76, height: 76 }), c = cv.getContext('2d');
  c.translate(38, 38);
  try { type.icon?.(c, 64, 0); } catch (e) { console.error(e); }
  return cv;
}

/** Keep the Size/Rotation sliders in step with handle drags and wheel zoom. */
function syncTransform() {
  const it = selected(), box = $('#inspector');
  if (!it || box.hidden) return;
  const deg = Math.round(((it.rot * 180 / Math.PI + 540) % 360) - 180);
  const sc = $('input[data-opt=scale]', box), ro = $('input[data-opt=rot]', box);
  if (sc && document.activeElement !== sc) sc.value = it.scale;
  if (ro && document.activeElement !== ro) ro.value = deg;
  if (sc) fill(sc);
  if (ro) fill(ro);
  const vs = $('[data-val=scale]', box), vr = $('[data-val=rot]', box);
  if (vs) vs.textContent = Math.round(it.scale * 100) + '%';
  if (vr) vr.textContent = deg + '°';
}

function optionField(it, o) {
  const v = it.opts[o.key];
  const set = (val) => { it.opts[o.key] = val; };
  let input;
  if (o.type === 'select') {
    input = h('select', { 'data-opt': o.key, onchange: (e) => { checkpoint(); set(e.target.value); } },
      o.choices.map((c) => h('option', { value: c.value, selected: c.value === v }, c.label)));
  } else if (o.type === 'checkbox') {
    input = h('input', { type: 'checkbox', 'data-opt': o.key, checked: !!v, onchange: (e) => { checkpoint(); set(e.target.checked); } });
  } else if (o.type === 'image') {
    const file = h('input', {
      type: 'file', accept: 'image/*', 'data-opt': o.key, class: 'visually-hidden',
      onchange: async (e) => {
        const f = e.target.files[0];
        if (!f) return;
        try { const url = await downscale(f); checkpoint(); set(url); renderInspector(); toast('Image added'); }
        catch { toast('Could not read that image'); }
      },
    });
    input = h('div', { class: 'row upload' },
      v ? h('img', { class: 'upload-thumb', src: v, alt: 'Current image' }) : null,
      h('button', { type: 'button', onclick: () => file.click() }, v ? 'Change' : [ico('photo'), 'Upload photo or logo']),
      v ? h('button', { type: 'button', onclick: () => { checkpoint(); set(null); renderInspector(); } }, 'Remove') : null,
      file);
  } else if (o.type === 'color') {
    return colorField(o.label, v ?? '#ffffff', { 'data-opt': o.key }, set);
  } else {
    input = h('input', {
      type: o.type === 'range' ? 'range' : 'text',
      min: o.min, max: o.max, step: o.step, value: v ?? '', 'data-opt': o.key,
      oninput: (e) => { beginEdit(); set(o.type === 'range' ? +e.target.value : e.target.value); }, onchange: endEdit,
    });
  }
  if (o.type === 'image') return h('div', { class: 'field' }, h('span', {}, o.label), input);
  return h('label', { class: 'field' }, h('span', {}, o.label), input);
}

/** Read an uploaded image and shrink it to <= 512px so saves stay small. */
function downscale(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = reject;
    r.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const k = Math.min(1, 512 / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL(/png|gif|svg|webp/.test(file.type) ? 'image/png' : 'image/jpeg', 0.9));
      };
      img.src = r.result;
    };
    r.readAsDataURL(file);
  });
}

// ---------- group photo ----------
// Faces live only in memory (not saved): four photos would blow the localStorage quota.
// Each face = { img (the upload), crop: { x, y, s } (square, image px: centre + side), cut (square canvas of the crop) }.
const photo = { faces: [null, null, null, null], pose: 0 };
const syncPeople = () => setPeople(photo.faces.filter(Boolean).map((f) => f.cut), photo.pose);
const FACE_PX = 256;

/** Where a face usually is: portraits are head-and-shoulders with the face in the upper third, so zoom in there.
 *  Square photos are mostly already-cropped headshots; landscapes put the face mid-frame. */
function defaultCrop(img) {
  const w = img.naturalWidth, h = img.naturalHeight, m = Math.min(w, h), r = h / w;
  const s = m * (r > 1.15 ? 0.62 : r > 0.95 ? 0.8 : 0.6), y = h * (r > 1.15 ? 0.3 : r > 0.95 ? 0.45 : 0.42);
  return clampCrop(img, { x: w / 2, y, s });
}
function clampCrop(img, c) {
  const w = img.naturalWidth, h = img.naturalHeight, s = Math.min(Math.max(c.s, Math.min(w, h) / 5), Math.min(w, h));
  return { s, x: Math.min(Math.max(c.x, s / 2), w - s / 2), y: Math.min(Math.max(c.y, s / 2), h - s / 2) };
}
function drawCrop(canvas, f) {
  const { x, y, s } = f.crop, ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(f.img, x - s / 2, y - s / 2, s, s, 0, 0, canvas.width, canvas.height);
}
function recut(f) {
  f.cut ||= Object.assign(document.createElement('canvas'), { width: FACE_PX, height: FACE_PX });
  drawCrop(f.cut, f);
  f.thumb = f.cut.toDataURL('image/jpeg', 0.85);
}

/** Drag to move the photo, slider / wheel / pinch to zoom; the circle is exactly what goes on the standee's head. */
function faceEditor(slot) {
  const f = photo.faces[slot], root = $('#modal-root');
  const view = h('canvas', { class: 'fe-view', width: 480, height: 480, 'data-testid': 'face-crop', 'aria-label': 'Drag to move the photo' });
  const m = Math.min(f.img.naturalWidth, f.img.naturalHeight);
  const zoom = h('input', { type: 'range', min: '1', max: '5', step: '0.01', value: String(m / f.crop.s), 'aria-label': 'Zoom', 'data-testid': 'face-zoom' });
  const draw = () => drawCrop(view, f);
  const set = (c) => { f.crop = clampCrop(f.img, c); zoom.value = String(m / f.crop.s); draw(); };
  zoom.addEventListener('input', () => set({ ...f.crop, s: m / +zoom.value }));
  view.addEventListener('wheel', (e) => { e.preventDefault(); set({ ...f.crop, s: f.crop.s * Math.exp(e.deltaY * 0.0015) }); }, { passive: false });
  const pts = new Map(); let last = null;
  const spread = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  view.addEventListener('pointerdown', (e) => { view.setPointerCapture(e.pointerId); pts.set(e.pointerId, e); last = pts.size === 2 ? spread() : null; });
  view.addEventListener('pointermove', (e) => {
    const prev = pts.get(e.pointerId); if (!prev) return;
    pts.set(e.pointerId, e);
    const k = f.crop.s / view.clientWidth; // image px per screen px
    if (pts.size === 2) { const d = spread(); set({ ...f.crop, s: f.crop.s * (last / d) }); last = d; }
    else set({ ...f.crop, x: f.crop.x - (e.clientX - prev.clientX) * k, y: f.crop.y - (e.clientY - prev.clientY) * k });
  });
  const up = (e) => { pts.delete(e.pointerId); last = null; };
  view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
  const release = trapPage();
  const done = () => { root.replaceChildren(); release(); recut(f); syncPeople(); drawPhoto(); $(`[data-testid=face-${slot}]`)?.focus(); };
  const ok = h('button', { class: 'primary', 'data-testid': 'face-done', onclick: done }, 'Done');
  const change = h('button', { onclick: () => { root.replaceChildren(); release(); pickFace(slot); } }, 'Change photo');
  root.replaceChildren(h('div', { class: 'bx-backdrop', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'fe-title',
    onkeydown: (e) => { if (e.key === 'Escape' || (e.key === 'Enter' && !e.target.closest('button'))) done(); } }, // Enter on a button is that button's
  h('div', { class: 'face-editor panel' },
    h('h2', { id: 'fe-title' }, 'Fit the face in the circle'),
    h('div', { class: 'fe-frame' }, view),
    h('label', { class: 'fe-zoom' }, h('span', { 'aria-hidden': 'true' }, '−'), zoom, h('span', { 'aria-hidden': 'true' }, '+')),
    h('div', { class: 'fe-actions' }, change, ok))));
  draw();
  ok.focus();
}
let pickFace = () => {};

function togglePhoto(on = !document.body.hasAttribute('data-photo')) {
  document.body.toggleAttribute('data-photo', on);
  $('[data-testid=screenshot]').setAttribute('aria-pressed', String(on));
  if (on) { select(null); renderPhoto(); syncPeople(); } else { $('#photo')?.remove(); setPeople([], 0); }
}

async function addFace(slot, file) {
  try {
    const img = new Image();
    img.src = await downscale(file);
    await img.decode();
    const f = { img, crop: defaultCrop(img) };
    recut(f);
    photo.faces[slot] = f;
    syncPeople(); renderPhoto();
    faceEditor(slot);
  } catch { toast('Could not read that image'); }
}

function renderPhoto(fallback) { keepFocus($('#photo'), drawPhoto, fallback); }
function drawPhoto() {
  const file = h('input', { type: 'file', accept: 'image/*', class: 'visually-hidden', 'data-testid': 'face-file',
    onchange: (e) => { const f = e.target.files[0]; if (f) addFace(+file.dataset.slot, f); e.target.value = ''; } });
  const pick = pickFace = (slot) => { file.dataset.slot = slot; file.click(); };
  const cups = photo.faces.map((f, i) => h('div', { class: 'ph-slot' },
    h('button', { class: 'ph-cup' + (f ? '' : ' empty'), 'data-testid': 'face-' + i, 'aria-label': f ? `Adjust face ${i + 1}` : `Add face ${i + 1}`, onclick: () => (f ? faceEditor(i) : pick(i)) },
      f ? h('img', { src: f.thumb, alt: '' }) : '+'),
    f ? h('button', { class: 'ph-x', 'aria-label': `Remove face ${i + 1}`, onclick: () => { photo.faces[i] = null; syncPeople(); renderPhoto(`[data-testid=face-${i}]`); } }, '×') : null));
  const setPose = (p) => { photo.pose = p; syncPeople(); renderPhoto(); };
  const poses = GROUP_POSES.map((p, i) => h('button', { class: 'ph-pose', 'aria-pressed': String(i === photo.pose), onclick: () => setPose(i) }, p.name));
  const dice = h('button', { class: 'ph-pose', title: 'Random pose', 'aria-label': 'Random pose', 'data-testid': 'pose-random',
    onclick: () => setPose((photo.pose + 1 + Math.floor(Math.random() * (GROUP_POSES.length - 1))) % GROUP_POSES.length) }, '🎲');
  const shutter = h('button', { class: 'ph-shutter', title: 'Take photo', 'aria-label': 'Take photo', 'data-testid': 'shutter',
    onclick: () => { const a = h('a', { href: screenshot(), download: 'my-christmas-tree.png' }); document.body.append(a); a.click(); a.remove(); } });
  const close = h('button', { class: 'ph-close', 'aria-label': 'Close photo mode', onclick: () => togglePhoto(false) }, '×');
  const el = h('div', { id: 'photo', class: 'panel' }, h('div', { class: 'ph-faces' }, cups), h('div', { class: 'ph-poses' }, poses, dice), shutter, close, file);
  const old = $('#photo');
  if (old) old.replaceWith(el); else document.body.append(el);
}

// ---------- spot discovery ----------
let opening = false;
export async function onSpotClick(spot) {
  if (state.spots[spot.id]) { toast(`You already unpacked the ${spot.category} box.`); return; }
  if (opening) return;
  opening = true;
  state.spots[spot.id] = 'found';
  state.unlocked[spot.category] = true; // same step: a save while the box is open must never keep found-but-locked
  lastQuip = spot.quip;
  taunt = null; clearTimeout(tauntTimer); // the box's quip, not a leftover taunt
  renderSide();
  try {
    await openBox({ category: spot.category, label: spot.label, types: catalog.inCategory(spot.category) });
  } finally {
    opening = false;
  }
  trayCat = spot.category;
  renderTray();
  renderSide();
  const cat = CATEGORIES.find((c) => c.id === spot.category);
  toast(`${cat?.label ?? spot.category} unlocked!`);
  if (spots().every((s) => state.spots[s.id])) finaleNote().then(() => setPhase('decorate'));
}

// ---------- top bar ----------
const lbl = (t) => h('span', { class: 'lbl' }, t);
function refreshAll() { endEdit(); select(null); renderSide(); renderTray(); syncNight(); }
const syncNight = () => {
  document.body.toggleAttribute('data-night', !!state.dark);
  const b = $('[data-testid=night]');
  if (!b) return;
  b.replaceChildren(ico(state.dark ? 'sun' : 'moon'), lbl(state.dark ? 'Lights on' : 'Lights off'));
  b.classList.toggle('lit', !!state.dark);
  b.setAttribute('aria-pressed', String(!!state.dark));
};

export function initUI() {
  $('#phases').replaceChildren(...[['tree', 'Tree & place'], ['find', 'Find'], ['decorate', 'Decorate']].map(([p, l], i) =>
    h('button', { class: 'phase-tab', 'data-phase': p, onclick: () => setPhase(p) }, h('span', { class: 'face' }, h('span', { class: 'n' }, String(i + 1)), h('span', { class: 'pl' }, l)))));
  const night = h('button', { 'data-testid': 'night', title: 'Room lights on/off', 'aria-label': 'Room lights', 'aria-pressed': 'false', onclick: () => { state.dark = !state.dark; syncNight(); } });
  const sep = () => h('span', { class: 'sep' });
  $('#actions').replaceChildren(
    night, sep(),
    h('button', { title: 'Undo (Ctrl+Z)', 'aria-label': 'Undo', 'data-testid': 'undo', onclick: () => { if (undo()) refreshAll(); } }, ico('undo')), sep(),
    h('button', { title: 'Save to this browser', 'aria-label': 'Save', onclick: () => { const r = save(); toast(r === true ? 'Saved' : r ? 'Saved, but some photos were too big to keep' : 'Could not save (storage full?)'); } }, ico('save')),
    h('button', { title: 'Load saved tree', 'aria-label': 'Load', onclick: () => { const r = load(); if (r) { lastQuip = null; refreshAll(); setPhase(ui.phase); toast(r === 'partial' ? 'Loaded (some photos were too big to save)' : 'Loaded'); } else toast('No save found'); } }, ico('load')),
    h('button', { title: 'Group photo by the tree', 'aria-label': 'Photo', 'data-testid': 'screenshot', onclick: () => togglePhoto() }, ico('photo')), sep(),
    h('button', { title: 'Start over', 'aria-label': 'Reset', onclick: () => { if (confirm('Take everything off the tree and start over? (Found boxes stay unlocked.)')) { reset(); refreshAll(); setPhase('tree'); } } }, ico('reset')),
  );
  syncNight();
  document.addEventListener('input', (e) => { if (e.target.type === 'range') fill(e.target); });
  ui.listeners.add((reason) => { if (reason === 'transform') syncTransform(); else { if (reason === 'select') endEdit(); renderInspector(); } });
  window.addEventListener('keydown', (e) => {
    if ($('#modal-root').childElementCount) return; // inert doesn't stop window keys: no undo/delete behind a dialog
    if (e.target.closest('input, select, textarea') && !(e.ctrlKey || e.metaKey)) return; // keys belong to the focused control (Ctrl+Z still undoes)
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (undo()) refreshAll(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') deleteSelected();
    else if (e.key === 'Escape') select(null);
  });
  let t = 0;
  setInterval(() => { t += 0.1; if (thumbs.length && ui.phase === 'decorate' && !document.hidden && !document.body.hasAttribute('data-photo')) drawThumbs(t); }, 100);
  // dev hack: ?skipfind unlocks every box and jumps straight to decorating
  // autosave on leave/tab-hide (pagehide alone misses mobile tab kills), auto-restore on start
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  window.addEventListener('pagehide', save);
  const restored = load();
  if (restored) dropCheckpoint(); // so Ctrl+Z can't undo the restore back to a bare tree
  const skipFind = new URLSearchParams(location.search).has('skipfind');
  if (skipFind) {
    for (const s of spots()) { state.spots[s.id] = 'found'; state.unlocked[s.category] = true; }
  }
  renderTray();
  syncNight();
  setPhase(skipFind ? 'decorate' : restored && state.items.length ? 'decorate' : 'tree');
  if (restored) toast(restored === 'partial' ? 'Welcome back! Some photos were too big to save, so they were left off.' : 'Welcome back! Your tree is just as you left it.');
}

import { state, CATEGORIES, checkpoint, undo, reset, save, load, hasSave } from './state.js';
import { catalog } from './catalog.js';
import { TREE_TYPES, POTS } from './scene/tree3d.js';
import { ROOM_SPOTS } from './scene/room3d.js';
import { openBox } from './ui/boxes.js';
import {
  ui, emit, selected, select, placeItem, randomPoint, deleteSelected, duplicateSelected, typeOf, screenshot,
} from './engine.js';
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

// ---------- phases ----------
export function setPhase(p) {
  ui.phase = p;
  document.body.dataset.phase = p;
  document.querySelectorAll('.phase-tab').forEach((b) => b.classList.toggle('active', b.dataset.phase === p));
  if (p !== 'decorate') select(null);
  renderSide();
  if (p === 'find' && !introSeen && !ROOM_SPOTS.some((s) => state.spots[s.id])) { introSeen = true; introNote(); }
}

function renderSide() {
  const side = $('#side');
  side.replaceChildren(...(ui.phase === 'tree' ? treePanel() : ui.phase === 'find' ? findPanel() : decoratePanel()));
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

function treePanel() {
  const tr = state.tree;
  const types = h('div', { class: 'tree-types' }, TREE_TYPES.map((tt) =>
    h('button', {
      class: 'chip' + (tr.type === tt.id ? ' active' : ''), 'data-tree-type': tt.id,
      onclick: () => { checkpoint(); Object.assign(tr, { type: tt.id }, tt.defaults); renderSide(); },
    }, tt.name)));
  const swatches = ['#2f6b3a', '#1f4d2c', '#4f7f5a', '#7fa38a', '#f4f7f6', '#c9d3db', '#e8a1c4', '#3a6fd8', '#c73a3a', '#d4af37', '#222222', '#8e5bd6'];
  const color = h('input', {
    type: 'color', value: tr.color, 'data-tree': 'color',
    oninput: (e) => { beginEdit(); tr.color = e.target.value; }, onchange: endEdit,
  });
  return [
    h('h2', {}, '1 · Choose your tree'),
    h('p', { class: 'muted' }, 'Pick a tree and shape it — changes show live. Drag the room to look around.'),
    types,
    slider('Height', 'height', 0.35, 1, 0.01, tr),
    slider('Width', 'width', 0.35, 1, 0.01, tr),
    slider('Bushiness', 'density', 0, 1, 0.01, tr),
    slider('Snow / flocking', 'snow', 0, 1, 0.01, tr),
    h('label', { class: 'field' }, h('span', {}, 'Colour'),
      h('div', { class: 'swatches' }, color, swatches.map((c) =>
        h('button', { class: 'swatch', style: `background:${c}`, title: c, onclick: () => { checkpoint(); tr.color = c; color.value = c; } })))),
    h('label', { class: 'field' }, h('span', {}, 'Pot / stand'),
      h('select', {
        'data-tree': 'pot',
        onchange: (e) => { checkpoint(); tr.pot = e.target.value; const p = POTS.find((x) => x.id === tr.pot); if (p?.defaultColor) tr.potColor = p.defaultColor; renderSide(); },
      }, POTS.map((p) => h('option', { value: p.id, selected: p.id === tr.pot }, p.name)))),
    h('label', { class: 'field' }, h('span', {}, 'Pot colour'),
      h('input', { type: 'color', value: tr.potColor, 'data-tree': 'potColor', oninput: (e) => { beginEdit(); tr.potColor = e.target.value; }, onchange: endEdit })),
    h('button', { class: 'primary', 'data-testid': 'to-find', onclick: () => setPhase('find') }, 'Next: find the decorations →'),
  ];
}

// ---------- find: Jingles the naughty elf ----------
const ELF_SIGN = '— Jingles 🧝 (Naughty List: 247 years in a row)';
const HINT_AFTER = 40_000; // each 40 s stuck on one riddle reveals the next hint step
let hintSpot = null, hintLevel = 0, hintTimer = 0, introSeen = false, lastQuip = null;
const setHint = (lvl) => { hintLevel = lvl; ui.pointAt = lvl >= 2; renderSide(); };

/** A paper note from the elf over the room; resolves when its button is pressed. */
function elfNote(title, paras, btn, testid) {
  return new Promise((resolve) => {
    const go = h('button', { class: 'primary', 'data-testid': testid + '-go', onclick: () => { root.replaceChildren(); resolve(); } }, btn);
    const root = $('#modal-root');
    root.replaceChildren(h('div', { class: 'bx-backdrop', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'elf-title' },
      h('div', { class: 'elf-note big', 'data-testid': testid },
        h('h2', { id: 'elf-title' }, title), paras.map((p) => h('p', {}, p)), h('p', { class: 'elf-sign' }, ELF_SIGN), go)));
    go.focus();
  });
}

const introNote = () => elfNote('Ho ho HOLD ON!', [
  'Did you think decorating would be EASY? Pfft. While you were busy picking a tree, I tiptoed round and hid every single box of decorations. Lights, baubles, the lot. Hee hee!',
  'I\'m not TOTALLY mean. I left you riddles. Solve each one, find the box, and you get the next. Five boxes, five riddles. Ready?',
], 'Let\'s find them!', 'elf-intro');

const finaleNote = () => elfNote('You found them ALL?!', [
  'Fine, FINE. Go make that tree gorgeous. I\'ll be watching… 👀',
  'Merry Christmas!',
], 'Let\'s decorate! →', 'elf-finale');

function findPanel() {
  const next = ROOM_SPOTS.find((s) => !state.spots[s.id]);
  const found = ROOM_SPOTS.filter((s) => state.spots[s.id]).length;
  if (next?.id !== hintSpot) { hintSpot = next?.id; hintLevel = 0; ui.pointAt = false; }
  clearTimeout(hintTimer);
  if (next && hintLevel < 2) hintTimer = setTimeout(() => ui.phase === 'find' && setHint(hintLevel + 1), HINT_AFTER);
  return [
    h('h2', {}, '2 · Find the decorations'),
    h('p', { class: 'muted' }, `A naughty elf hid the boxes! Solve the riddle, then click the spot to search. (${found}/${ROOM_SPOTS.length} found)`),
    next
      ? h('div', { class: 'elf-note', 'data-testid': 'clue-card' },
        lastQuip && h('p', { class: 'elf-quip', 'data-testid': 'elf-quip' }, `“${lastQuip}”`),
        h('h3', {}, `Riddle ${found + 1} of ${ROOM_SPOTS.length}`),
        h('p', { class: 'elf-riddle', 'data-testid': 'hint' }, next.hint),
        hintLevel >= 1 ? h('p', { class: 'elf-nudge', 'data-testid': 'nudge' }, '🤫 ', next.nudge) : null,
        hintLevel >= 2 ? h('p', { class: 'elf-nudge' }, '🙄 Oh, alright… follow the glowing arrow.') : null,
        h('p', { class: 'elf-sign' }, '— Jingles 🧝'),
        hintLevel < 2 ? h('button', { class: 'elf-help', 'data-testid': 'need-hint', onclick: () => setHint(hintLevel + 1) },
          hintLevel ? '🙈 Still stuck? Show me!' : '🤔 Need a hint?') : null)
      : h('div', { class: 'hint done' }, '🎉 You found every box! Time to decorate.'),
    h('ul', { class: 'checklist' }, ROOM_SPOTS.map((s) => {
      const cat = CATEGORIES.find((c) => c.id === s.category);
      return h('li', { class: state.spots[s.id] ? 'done' : '' }, `${state.spots[s.id] ? '✅' : '📦'} ${cat?.label ?? s.category}`, h('small', {}, state.spots[s.id] ? ` — ${s.label}` : ' — ???'));
    })),
    h('button', { class: found ? 'primary' : '', 'data-testid': 'to-decorate', onclick: () => setPhase('decorate') }, 'Next: decorate →'),
  ];
}

function decoratePanel() {
  return [
    h('h2', {}, '3 · Decorate!'),
    h('p', { class: 'muted' }, 'Drag decorations from the tray onto the tree, or click one to hang it somewhere random.'),
    h('ul', { class: 'tips' },
      h('li', {}, 'Drag empty space to walk around the tree, scroll to zoom.'),
      h('li', {}, 'Click a decoration to select it; drag it to move it round the tree.'),
      h('li', {}, 'Resize with the mouse wheel over it, or the Size / Rotation sliders.'),
      h('li', {}, 'Lights & garlands spiral around the tree — select one to change its pattern or draw your own path.'),
      h('li', {}, 'Del removes, Ctrl+Z undoes.'),
      h('li', {}, 'Turn the room lights off 🌙 to see the lights shine!')),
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
      }, h('option', { value: '' }, '— choose —'), PATTERNS.map((p) => h('option', { value: p.id }, p.name)))),
  ];
}

// ---------- tray ----------
let trayCat = 'baubles';
const thumbs = [];

function renderTray() {
  const tabs = $('#tray-tabs');
  tabs.replaceChildren(...CATEGORIES.map((c) =>
    h('button', {
      class: 'tray-tab' + (c.id === trayCat ? ' active' : '') + (state.unlocked[c.id] ? '' : ' locked'),
      'data-cat': c.id, onclick: () => { trayCat = c.id; renderTray(); },
    }, (state.unlocked[c.id] ? c.icon : '🔒') + ' ' + c.label)));
  const grid = $('#tray-grid');
  thumbs.length = 0;
  if (!state.unlocked[trayCat]) {
    const spot = ROOM_SPOTS.find((s) => s.category === trayCat);
    grid.replaceChildren(h('div', { class: 'locked-msg' },
      `🔒 This box hasn't been found yet. `, h('b', {}, spot ? spot.hint : ''), ' ',
      h('button', { onclick: () => setPhase('find') }, 'Go searching')));
    return;
  }
  grid.replaceChildren(...catalog.inCategory(trayCat).map((type) => {
    const cv = h('canvas', { width: 128, height: 128 });
    thumbs.push({ cv, type });
    const el = h('div', { class: 'thumb', title: type.name, 'data-testid': 'tray-item', 'data-cat': type.category, 'data-type': type.id }, cv, h('span', {}, type.name));
    el.addEventListener('pointerdown', (e) => startTrayDrag(e, type));
    return el;
  }));
  drawThumbs(0);
}

function drawThumbs(t) {
  for (const { cv, type } of thumbs) {
    const c = cv.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, 128, 128);
    c.translate(64, 64);
    try { type.icon ? type.icon(c, 104, t) : null; } catch (e) { console.error(e); }
  }
}

function startTrayDrag(e, type) {
  if (e.button !== 0) return;
  e.preventDefault();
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
}

function report(res, type) {
  if (typeof res === 'string') toast(res);
  else if (type.kind === 'strand') toast(`${type.name} wrapped around the tree ✨`);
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
      h('button', { 'data-testid': 'draw-path', onclick: () => { ui.drawPathFor = it.id; toast('Now drag across the tree to draw the strand path'); } }, '✏️ Draw path'),
      h('button', { onclick: () => { checkpoint(); it.mode = 'spiral'; it.points = []; } }, '🌀 Spiral')));
  }
  box.replaceChildren(
    h('div', { class: 'insp-head' }, h('b', {}, type.name), h('button', { class: 'x', title: 'Deselect', onclick: () => select(null) }, '×')),
    ...fields,
    h('div', { class: 'row' },
      h('button', { onclick: duplicateSelected, title: 'Duplicate' }, '⧉ Copy'),
      h('button', { class: 'danger', 'data-testid': 'delete', onclick: deleteSelected }, '🗑 Delete')),
  );
  syncTransform();
}

/** Keep the Size/Rotation sliders in step with handle drags and wheel zoom. */
function syncTransform() {
  const it = selected(), box = $('#inspector');
  if (!it || box.hidden) return;
  const deg = Math.round(((it.rot * 180 / Math.PI + 540) % 360) - 180);
  const sc = $('input[data-opt=scale]', box), ro = $('input[data-opt=rot]', box);
  if (sc && document.activeElement !== sc) sc.value = it.scale;
  if (ro && document.activeElement !== ro) ro.value = deg;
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
        try { const url = await downscale(f); checkpoint(); set(url); renderInspector(); toast('Image added 🖼️'); }
        catch { toast('Could not read that image'); }
      },
    });
    input = h('div', { class: 'row upload' },
      v ? h('img', { class: 'upload-thumb', src: v, alt: 'Current image' }) : null,
      h('button', { type: 'button', onclick: () => file.click() }, v ? '🔁 Change' : '📷 Upload photo / logo'),
      v ? h('button', { type: 'button', onclick: () => { checkpoint(); set(null); renderInspector(); } }, 'Remove') : null,
      file);
  } else {
    input = h('input', {
      type: o.type === 'range' ? 'range' : o.type === 'color' ? 'color' : 'text',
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

// ---------- spot discovery ----------
let opening = false;
export async function onSpotClick(spot) {
  if (state.spots[spot.id]) { toast(`You already unpacked the ${spot.category} box.`); return; }
  if (opening) return;
  opening = true;
  state.spots[spot.id] = 'found';
  lastQuip = spot.quip;
  renderSide();
  try {
    await openBox({ category: spot.category, label: spot.label, types: catalog.inCategory(spot.category) });
  } finally {
    opening = false;
  }
  state.unlocked[spot.category] = true;
  trayCat = spot.category;
  renderTray();
  renderSide();
  const cat = CATEGORIES.find((c) => c.id === spot.category);
  toast(`${cat?.icon ?? ''} ${cat?.label ?? spot.category} unlocked!`);
  if (ROOM_SPOTS.every((s) => state.spots[s.id])) finaleNote().then(() => setPhase('decorate'));
}

// ---------- top bar ----------
const lbl = (t) => h('span', { class: 'lbl' }, ' ' + t);
function refreshAll() { select(null); renderSide(); renderTray(); syncNight(); }
const syncNight = () => { const b = $('[data-testid=night]'); if (b) b.replaceChildren(state.dark ? '☀️' : '🌙', lbl(state.dark ? 'Lights on' : 'Lights off')); };

export function initUI() {
  $('#phases').replaceChildren(...[['tree', '1 Tree'], ['find', '2 Find'], ['decorate', '3 Decorate']].map(([p, l]) =>
    h('button', { class: 'phase-tab', 'data-phase': p, onclick: () => setPhase(p) }, l)));
  const night = h('button', { 'data-testid': 'night', title: 'Room lights on/off', 'aria-label': 'Room lights', onclick: () => { state.dark = !state.dark; syncNight(); } }, '🌙', lbl('Lights off'));
  $('#actions').replaceChildren(
    night,
    h('button', { title: 'Undo (Ctrl+Z)', 'aria-label': 'Undo', 'data-testid': 'undo', onclick: () => { if (undo()) refreshAll(); } }, '↶', lbl('Undo')),
    h('button', { title: 'Save to this browser', 'aria-label': 'Save', onclick: () => toast(save() ? 'Saved 💾' : 'Could not save (storage full?)') }, '💾', lbl('Save')),
    h('button', { title: 'Load saved tree', 'aria-label': 'Load', onclick: () => { if (load()) { refreshAll(); setPhase(ui.phase); toast('Loaded 📂'); } else toast('No save found'); } }, '📂', lbl('Load')),
    h('button', { title: 'Download a PNG', 'aria-label': 'Photo', 'data-testid': 'screenshot', onclick: () => { const a = h('a', { href: screenshot(), download: 'my-christmas-tree.png' }); document.body.append(a); a.click(); a.remove(); } }, '📷', lbl('Photo')),
    h('button', { title: 'Start over', 'aria-label': 'Reset', onclick: () => { if (confirm('Take everything off the tree and start over? (Found boxes stay unlocked.)')) { reset(); refreshAll(); setPhase('tree'); } } }, '⟲', lbl('Reset')),
  );
  ui.listeners.add((reason) => { if (reason === 'transform') syncTransform(); else renderInspector(); });
  window.addEventListener('keydown', (e) => {
    if (e.target.closest('input, select, textarea') && !(e.ctrlKey || e.metaKey)) return; // keys belong to the focused control (Ctrl+Z still undoes)
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (undo()) refreshAll(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') deleteSelected();
    else if (e.key === 'Escape') select(null);
  });
  let t = 0;
  setInterval(() => { t += 0.1; if (thumbs.length && ui.phase === 'decorate' && !document.hidden) drawThumbs(t); }, 100);
  renderTray();
  setPhase('tree');
  if (hasSave()) toast('You have a saved tree — press 📂 Load to continue it.');
}

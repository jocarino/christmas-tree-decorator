export const SCENE = { w: 1600, h: 1000 };
export const CATEGORIES = [
  { id: 'baubles', label: 'Baubles', icon: '🔴' },
  { id: 'lights', label: 'Lights', icon: '💡' },
  { id: 'ornaments', label: 'Ornaments', icon: '❤️' },
  { id: 'toppers', label: 'Toppers', icon: '⭐' },
  { id: 'extras', label: 'Extras', icon: '🎁' },
];

const SAVE_KEY = 'xmas-tree-decorator-v1';

const fresh = () => ({
  tree: { type: 'fir', height: 0.75, width: 0.7, density: 0.7, color: '#2f6b3a', snow: 0, pot: 'terracotta', potColor: '#b5532f' },
  location: 'house', // where the tree stands (scene/room3d.js LOCATIONS)
  spots: {},     // spotId -> 'found' (spot ids are unique across locations)
  unlocked: {},  // category -> true
  items: [],
  dark: false,
  nextId: 1,
});

export const state = fresh();

const undoStack = [];
// Uploaded images are stored once and referenced from snapshots, so 60 undo steps don't each copy every photo.
const images = new Map(), imageRefs = [];
const IMG = '\u0000img:';
const intern = (_, v) => {
  if (typeof v !== 'string' || v.length < 1000 || !v.startsWith('data:')) return v;
  let id = images.get(v);
  if (id == null) { id = imageRefs.push(v) - 1; images.set(v, id); }
  return IMG + id;
};
const revive = (_, v) => (typeof v === 'string' && v.startsWith(IMG) ? imageRefs[+v.slice(IMG.length)] : v);
// Undo covers the tree and decorations only — found boxes and the room-light switch are progress/settings.
const snapshot = () => JSON.stringify({ tree: state.tree, items: state.items, nextId: state.nextId }, intern);

/** Call BEFORE mutating state for an undoable change. */
export function checkpoint() {
  undoStack.push(snapshot());
  if (undoStack.length > 60) undoStack.shift();
}

/** Forget the last checkpoint (the change it guarded turned out to be a no-op). */
export const dropCheckpoint = () => undoStack.pop();

export function undo() {
  const s = undoStack.pop();
  if (!s) return false;
  Object.assign(state, JSON.parse(s, revive));
  return true;
}

/** Bare tree again; found boxes and settings are kept. */
export function reset() {
  checkpoint();
  Object.assign(state, { tree: fresh().tree, items: [] });
}

/** Returns true (saved), 'partial' (saved without some uploaded images: they didn't fit) or false. */
export function save() {
  // on quota errors drop images biggest first, only as many as needed, rather than keep a stale older save
  const imgs = [...new Set(state.items.flatMap((i) => Object.values(i.opts).filter((v) => typeof v === 'string' && v.startsWith('data:image'))))]
    .sort((a, b) => b.length - a.length);
  const drop = new Set();
  for (let k = 0; k <= imgs.length; k++) {
    try {
      localStorage.setItem(SAVE_KEY, drop.size ? JSON.stringify({ ...state, imagesDropped: true }, (_, v) => (drop.has(v) ? null : v)) : JSON.stringify(state));
      return drop.size ? 'partial' : true;
    } catch { if (k < imgs.length) drop.add(imgs[k]); } // quota exceeded, or storage blocked (then every try fails)
  }
  return false;
}

export function load() {
  try {
    const s = localStorage.getItem(SAVE_KEY);
    if (!s) return false;
    const data = JSON.parse(s);
    const obj = (v) => v && typeof v === 'object' && !Array.isArray(v);
    if (!obj(data) || !Array.isArray(data.items) || !obj(data.tree)) return false;
    checkpoint();
    const base = fresh();
    const items = data.items.filter((i) => obj(i) && Number.isFinite(i.id) && i.cat && i.type && obj(i.opts));
    const { imagesDropped, ...rest } = data;
    Object.assign(state, base, rest, {
      tree: { ...base.tree, ...data.tree },
      spots: obj(data.spots) ? data.spots : {},
      unlocked: obj(data.unlocked) ? data.unlocked : {},
      items,
      nextId: Math.max(Number.isFinite(data.nextId) ? data.nextId : 1, ...items.map((i) => i.id + 1)),
    });
    return imagesDropped ? 'partial' : true;
  } catch {
    return false;
  }
}

export const hasSave = () => {
  try { return !!localStorage.getItem(SAVE_KEY); } catch { return false; }
};

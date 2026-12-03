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
// Undo covers the tree and decorations only — found boxes and the room-light switch are progress/settings.
const snapshot = () => JSON.stringify({ tree: state.tree, items: state.items, nextId: state.nextId });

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
  Object.assign(state, JSON.parse(s));
  return true;
}

/** Bare tree again; found boxes and settings are kept. */
export function reset() {
  checkpoint();
  Object.assign(state, { tree: fresh().tree, items: [] });
}

export function save() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false; // quota exceeded (large uploaded images) or storage blocked
  }
}

export function load() {
  try {
    const s = localStorage.getItem(SAVE_KEY);
    if (!s) return false;
    const data = JSON.parse(s);
    if (!data || typeof data !== 'object' || !Array.isArray(data.items) || typeof data.tree !== 'object') return false;
    checkpoint();
    const base = fresh();
    Object.assign(state, base, data, { tree: { ...base.tree, ...data.tree } });
    return true;
  } catch {
    return false;
  }
}

export const hasSave = () => {
  try { return !!localStorage.getItem(SAVE_KEY); } catch { return false; }
};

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
  spots: {},     // spotId -> 'found'
  unlocked: {},  // category -> true
  items: [],
  dark: false,
  nextId: 1,
});

export const state = fresh();

const undoStack = [];
const snapshot = () => JSON.stringify({ ...state });

/** Call BEFORE mutating state for an undoable change. */
export function checkpoint() {
  undoStack.push(snapshot());
  if (undoStack.length > 60) undoStack.shift();
}

export function undo() {
  const s = undoStack.pop();
  if (!s) return false;
  Object.assign(state, JSON.parse(s));
  return true;
}

export function reset() {
  checkpoint();
  Object.assign(state, fresh());
}

export function save() {
  try {
    localStorage.setItem(SAVE_KEY, snapshot());
    return true;
  } catch {
    return false; // quota exceeded (large uploaded images) or storage blocked
  }
}

export function load() {
  try {
    const s = localStorage.getItem(SAVE_KEY);
    if (!s) return false;
    checkpoint();
    Object.assign(state, fresh(), JSON.parse(s));
    return true;
  } catch {
    return false;
  }
}

export const hasSave = () => {
  try { return !!localStorage.getItem(SAVE_KEY); } catch { return false; }
};

import { BAUBLES } from './deco/baubles.js';
import { LIGHTS } from './deco/lights.js';
import { ORNAMENTS } from './deco/ornaments.js';
import { TOPPERS } from './deco/toppers.js';
import { EXTRAS } from './deco/extras.js';

const ALL = [...BAUBLES, ...LIGHTS, ...ORNAMENTS, ...TOPPERS, ...EXTRAS];
const byKey = new Map(ALL.map((t) => [t.category + '/' + t.id, t]));

export const catalog = {
  all: ALL,
  inCategory: (cat) => ALL.filter((t) => t.category === cat),
  get: (cat, id) => byKey.get(cat + '/' + id),
};

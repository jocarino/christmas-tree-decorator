# Module contracts (3D)

The game renders with **three.js** (`src/engine.js` owns renderer, camera, orbit controls, bloom,
raycasting, placement and selection). Units are **metres**, Y is up, the floor is `y = 0`,
the tree stands at the origin. The default camera looks at the tree from +Z.

## Tree (`src/scene/tree3d.js`)

```js
export const TREE_TYPES = [{ id, name, defaults: { color, snow, density? } }, ...]   // ≥ 8 types
export const POTS = [{ id, name, defaultColor }, ...]                                  // ≥ 5 pots
export function buildTree(tree, env) // -> { group: THREE.Group, geom, update?(env), dispose() }
```

`tree` = `{ type, height, width, density, color, snow, pot, potColor }` (`height`, `width`, `density`, `snow` are 0..1).
The engine rebuilds the tree (calling the old one's `dispose()`) whenever `tree` changes, so builds
must be fast (< ~30 ms) — use `InstancedMesh` / merged geometry for needles/branches.

`geom` = `{ baseY, topY, height, maxRadius, radiusAt(v), hitMesh, hooks }`
- `v` in 0..1 from the tip (`topY`) to the bottom of the foliage (`baseY`); `radiusAt(v)` = foliage radius there (m).
- `hitMesh`: an invisible (`visible = false` is fine, engine raycasts it explicitly) closed mesh roughly matching the
  foliage outer surface — decorations are placed where a ray hits it.
- `hooks`: `Vector3[]` points on actual branches; baubles/ornaments hang from the nearest one.
- Recommended scale: `height` slider maps foliage height to ~1.2–2.4 m; width to max radius ~0.45–0.95 m;
  pot top (`baseY`) ~0.35–0.5 m.

## Room (`src/scene/room3d.js`)

```js
export const LOCATIONS = [{ id, name, spots, build, dims?, hemi? }]   // house first; the rest in locations3d.js
export const spotsFor = (locId) => spots                             // 5 spots { id, label, category, call, hint, nudge, quip }, one per category, in hint order
export function buildRoom(env, locId)   // -> { group, spots: { [id]: THREE.Object3D }, update(env), dispose() }
```
- `state.location` picks the location; the engine rebuilds the room when it changes. Spot ids are unique across
  locations (found state is per spot), unlocked categories are global. Shared builders and the spot primitives
  (chest, cabinet, door, box, lid, floor hatch) live in `roomkit.js`.
- The house: a cosy living room around the tree. Room interior roughly x −4..4, z −3.5..3.5, ceiling ~3 m. Keep a clear
  circle of radius ~1.3 m around the tree. Camera usually sits around (0, 1.6, 4.2) looking at the tree, and pulls
  back/up in the Find phase — the 5 spots must be visible from there.
- `spots[id]` is the clickable object for that hiding place (engine raycasts it + its children).
- `update(env)` runs every frame: animate fire/snow, set night lighting (`env.dark` 0..1 eased), and show hints:
  when `env.phase === 'find'` and `env.pointAt` (the player asked for the last hint step), `env.nextSpot` gets a
  pulsing glow + bobbing arrow and other unfound spots faint sparkles (otherwise only the elf's riddles guide them); `env.hoverSpot` highlighted; found spots (`env.spots[id] === 'found'`) shown opened.
- The room owns the lighting (ambient / hemisphere / sun or lamp lights). At night (`env.dark → 1`) dim them
  strongly; warm fire + lamp light remain.

## Boxes (`src/ui/boxes.js`) — unchanged DOM modal: `openBox({ category, label, types }) -> Promise`.

## Decoration catalogues (`src/deco/*.js`)

Each exports an array of types:

```js
{
  id, name, category,            // baubles | lights | ornaments | toppers | extras
  kind: 'point' | 'strand',
  anchor: 'tree' | 'floor',
  snap: null | 'top' | 'base',   // top = tree tip; base = on the floor around the trunk (tree skirt)
  unique: false,                 // only one allowed (placing another replaces it)
  size: 0.07,                    // nominal radius in metres (item.size); engine applies item.scale on top
  opts: { ... }, options: [ { key, label, type: 'color'|'range'|'select'|'checkbox'|'image'|'text', min, max, step, choices } ],
  icon(ctx, size, t),            // 2D tray thumbnail on a canvas, centred at 0,0 in a size×size box (unchanged)
  build3d(item, env),            // -> THREE.Object3D
  update3d(obj, item, env),      // optional, every frame (animation only)
}
```

### Point items
`build3d` returns an object in **local space**; the engine places it:
- tree items: origin = attach point on the foliage surface. Local axes: **+Y = world up**, **+Z = outward from the
  trunk** (towards the viewer when facing that side), +X tangent. Hanging things (baubles, ornaments) should put
  their hook/cap at the origin and hang **down (−Y)**, pushed slightly out (+Z) so they don't sink into needles.
- `snap: 'top'`: origin = tree tip, object sits on/above it (+Y).
- floor items / `snap: 'base'`: origin = floor point, object rests on y = 0 going up.
- the engine applies `item.rot` (rotation around local Z for tree items, around Y for floor/top items) and
  `item.scale` on top of your object, so build at scale 1 with radius ≈ `item.size`.

### Strand items (lights, garland, tinsel, beads, ribbon)
`build3d` returns an object in **world space** following `env.strandPath(item)`: an array of `THREE.Vector3`
(world positions, already pushed slightly outside the foliage) each with extra fields `.s` (distance along the
strand, m) and `.n` (`THREE.Vector3` outward normal). `env.resample(path, spacing)` → evenly spaced points (same fields).
Strand opts the engine understands: `turns`, `from`, `to` (0..1 along the height). Lights also have `pattern`, `speed`.

### Rebuilds and animation
The engine calls `build3d` again (disposing the old object's geometries/materials it can reach) whenever
`item.opts`, `item.size` or (for strands) the path changes. Keep builds cheap; share geometries/materials via
module-level caches where possible (the engine's dispose skips anything with `userData.shared = true` on
the geometry/material). `update3d(obj, item, env)` is for per-frame animation only (twinkle, chase, shimmer).

### Glow
Bloom is on: anything with a bright emissive (or `MeshBasicMaterial` colour pushed above 1 via
`color.multiplyScalar(k)` with `toneMapped: false`) glows. Scale glow by `env.dark` (0 day .. 1 night) —
lights should look ON in daylight but really shine at night. Avoid creating many real `PointLight`s
(cost); the engine/room own the few real lights.

### env
`{ t, dt, dark, tree, geom, phase, three: THREE, camera, getImage(url) -> HTMLImageElement|null, strandPath, resample }`
`image` options store a data URL (≤ 512 px); `getImage` returns `null` until loaded — rebuild-free texture update:
check in `update3d` and swap in the texture once loaded.

## Group photo (`src/scene/people3d.js`)

`buildPeople()` → `{ group, set(faces, poseIdx), count, update(camera, geom) }`. Up to 4 flat cardboard standees
(one canvas-textured plane each, face photo clipped into the head) that stand either side of the tree on the
camera's side; `GROUP_POSES` are 5 group poses everyone does together. The engine exposes `setPeople` /
`peopleCount`; the UI's photo strip (camera button) owns the faces, kept in memory only (never saved).
The UI crops each upload to a square face (`defaultCrop` guesses where the face sits; the face editor lets you drag
and zoom it) and hands `setPeople` those square canvases, not the raw photos.
On portrait screens (`compact`, aspect < 0.9) they stand in one centred row in front of the tree instead, since a
side-by-side line can't fit in the room. While people are shown the engine frames the whole group (`groupHalfWidth`),
drops the side-panel view offset and keeps the strip's height free at the bottom.

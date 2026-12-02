# Module contracts

Everything renders on one 2D canvas in **scene coordinates**: a fixed logical
1600 × 1000 space (`SCENE` in `state.js`). The engine (`main.js`) scales it to
the window. Floor line is roughly y = 800.

## Tree (`src/scene/tree.js`)

```js
export const TREE_TYPES = [{ id, name, defaults: { color, snow, density? } }, ...]
export const POTS = [{ id, name, defaultColor }, ...]
export function getTreeGeom(tree) // -> geom (see below)
export function drawTree(ctx, tree, env) // draws pot + tree. Cache heavy work yourself (offscreen canvas keyed on params).
```

`tree` = `{ type, height, width, density, color, snow, pot, potColor }`
(`height`, `width`, `density`, `snow` are 0..1).

`geom` = `{ cx, topY, baseY, floorY, height, width, halfWidthAt(v), contains(x, y) }`
- `topY` = tip of the foliage, `baseY` = bottom of the foliage (pot sits below), `floorY` = where the pot meets the floor.
- `width` = full foliage width at the widest point.
- `halfWidthAt(v)`, `v` in 0..1 from tip to base: half-width of the silhouette in px.
- `contains(x, y)`: true if the point is on the foliage.

Tree-anchored items store normalised coords `u = (x - cx) / (width / 2)`, `v = (y - topY) / height`,
so they follow the tree when it is resized.

## Room (`src/scene/room.js`)

```js
export const ROOM_SPOTS = [{ id, label, category, x, y, w, h, hint }]  // hiding places, scene coords
export function drawRoom(ctx, env)       // background: walls, window, fireplace, sofa, stairs, cupboard, attic hatch, floor, rug
export function drawRoomGlow(ctx, env)   // optional extra pass after the night overlay (fire, window moonlight, lamps)
export function drawSpots(ctx, env)      // hints over hiding spots; env.spots = { [spotId]: 'hidden'|'found' }, env.nextSpot = id of the spot to hint, env.hoverSpot
```

`category` is one of `baubles | lights | ornaments | toppers | extras`.

## Boxes (`src/ui/boxes.js`)

```js
export function openBox({ category, label, types }) // -> Promise that resolves when the player has opened the box and closed the modal
```
DOM modal: a gift/storage box appears, player clicks it, lid opens with animation,
contents (icons of a few `types`) pop out. Must have a button with text **"Unpack"** that closes it
(and the box itself must be clickable, `data-testid="box"`).

## Decoration catalogues (`src/deco/*.js`)

Each exports an array of **types**:

```js
{
  id: 'glossy-red',            // unique within category
  name: 'Glossy Red',
  category: 'baubles',          // baubles | lights | ornaments | toppers | extras
  kind: 'point',                // 'point' (placed object) | 'strand' (spiral/path along tree)
  anchor: 'tree',               // 'tree' (must be dropped on foliage, follows tree) | 'floor' (anywhere, scene coords)
  snap: null,                   // 'top' (snaps to tree tip) | 'base' (snaps under tree) | null
  unique: false,                // true = only one allowed (placing again replaces the old one)
  layer: 'normal',              // 'under' = drawn before the tree (tree skirt) | 'normal'
  glow: false,                  // true = draw() is also called with env.pass === 'glow' after the night overlay
  size: 26,                     // default radius in scene px
  opts: { ... },                // default options (copied into each item)
  options: [ { key, label, type: 'color'|'range'|'select'|'checkbox'|'image'|'text', min, max, step, choices: [{value,label}] } ],
  icon(ctx, size, t),           // draw a tray thumbnail centred on 0,0 fitting a size×size box
  draw(ctx, item, env),         // see below
}
```

### Point items
Before `draw`, the engine has done `translate(x, y) rotate(item.rot) scale(item.scale)`.
Draw centred on 0,0 with radius `item.size`. `item.opts` holds the option values.

### Strand items (lights, garland, tinsel, beads)
`draw` gets an untransformed ctx. Use `env.strandPath(item)` -> `[{x, y, z, s}]` where
`z` in -1..1 is depth (negative = behind the tree) and `s` is distance along the strand in px.
`env.resample(path, spacing)` returns evenly spaced points with the same fields.
Strands are drawn in passes: `env.pass === 'back'` (after the tree, before point items:
draw only z < 0, dimmed), `'front'` (after point items: z >= 0), and `'glow'` (only if `glow: true`,
after the night overlay — draw bright bulbs/halos, ideally with `globalCompositeOperation = 'lighter'`).
Point items get `pass` = `'front'` normally and `'glow'` for the glow pass.

Strand options the engine understands: `opts.turns`, `opts.from`, `opts.to` (0..1 along the height).
Lights add `opts.pattern` (`PATTERNS` ids) and `opts.speed`.

### env
`{ t, dt, dark (0..1 night amount), tree, geom, pass, selected, getImage(dataUrl) -> HTMLImageElement|null, strandPath, resample }`

`image` options store a data URL (downscaled to <= 512 px by the engine). Use `env.getImage(url)`; it returns `null` until loaded.

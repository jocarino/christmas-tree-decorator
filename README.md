# 🎄 Deck the Tree

A cosy, mouse-driven **3D** Christmas tree decorating game that runs in the browser (three.js). You pick and shape a tree, hunt around the living room for the boxes of decorations, then decorate with baubles, animated lights, photo ornaments, toppers, garlands and presents. Turn the room lights off to watch it glow.

You can walk around the tree with the mouse, hang baubles anywhere on it, and watch the lights bloom when the room goes dark.

No backend. `npm run build` produces one self-contained `dist/index.html` that works from any static host **or opened directly from disk** (`file://`).

## Run it

```bash
npm install
npm run dev        # http://localhost:5173 with hot reload
npm run build      # -> dist/index.html (single inlined file)
npm run preview    # serve the built dist/
```

## How to play

1. **Tree:** choose from 10 tree types (Fir, Blue Spruce, Pine, Snowy Flocked, White, Silver Tinsel, Gold Tinsel, Pink Candy, Black Gothic, Rainbow). Use the sliders for height, width, bushiness and snow/flocking, pick any colour, and choose one of 7 pots/stands with any pot colour. Changes show live.
2. **Find:** the decoration boxes are hidden in the attic hatch, the dresser, behind the sofa, under the stairs and by the fireplace. Jingles, a naughty elf, hid them and leaves a riddle card in the side panel for each one. Stuck? **Need a hint?** gives a vaguer clue first, then the glowing outline and bobbing arrow (both also arrive on their own after 40 s per step). Click the spot, click the box to fling its lid off, then press **Unpack** to unlock that category.
3. **Decorate:**
   - Drag empty space to orbit around the tree; scroll to zoom.
   - Drag items from the tray onto the tree (they stick where your pointer hits the branches), or click an item to hang it on the side facing you.
   - Click a placed item to select it, then drag to slide it around the tree. The mouse wheel over it resizes it; the Size / Rotation sliders do too.
   - The inspector on the right has every option for the selected item, plus Copy and Delete.
   - Shortcuts: `Del` deletes, `Esc` deselects, `Ctrl+Z` undoes.

| Category | What's in it |
|---|---|
| Baubles | **20 types**: glossy, matte, glitter, candy stripe, polka dot, mirror disco, frosted glass, kintsugi cracked gold, swirl, snowflake print, mercury glass, snow globe, tartan, ombré, metallic, pearl, glitter band, hand-painted holly, teardrop finial, sequin. Colours and finish are editable. |
| Lights | **20 types**: mini warm/cool/multi, C9 glass, C7 ceramic, copper fairy, icicle, net, globe, star, snowflake, candle, LED rope, bubble, Edison filament, macaron, holly berries, rainbow pixel, firefly clusters, paper lanterns. **13 animated patterns**: steady, twinkle, chase, fade, alternate, rainbow wave, strobe, sparkle, colour cycle, waves, fill, fireworks, candle flicker. Each string has speed, brightness, turns, spacing and start/end height. Strings spiral around the tree, or press **Draw path** and drag your own route. The side panel has a pattern picker that changes every string at once. |
| Ornaments | **19 flat shapes**: heart, star, wood slice, bell, stocking, gingerbread man, snowflake, tree, candy cane, photo frame, tile, medallion, mitten, house, moon, bauble, hexagon, diamond, cloud. **Upload a photo or logo** and it is clipped to the shape. You can set fit (cover/contain/stretch), zoom, image X/Y, background, border colour and width, finish (wood, painted, glitter, gold foil, acrylic) and optional text. |
| Toppers | **10**: golden 5-point star, silver 8-point star, Star of Bethlehem, angel, big bow, ice snowflake, radiant glowing star (animated), Moravian star, glass finial, Santa hat. A topper always snaps to the tip, and there is only one at a time. |
| Extras | **21**: gold and silver tinsel, bead and pearl garlands, satin ribbon, popcorn & cranberry string, paper chain, candy cane, bow, pinecone, icicle, gingerbread, holly, bell, crystal snowflake, 4 kinds of presents, a teddy bear, and a tree skirt in 4 styles. |

**Top right:** Lights off/on, undo, save / load (to `localStorage`), download a PNG photo, start over (takes everything off the tree; found boxes stay unlocked). Hover an icon for its name.

**Look:** the UI is themed as the box the decorations came out of: cream paper panels, kraft gift tags on a twine for the three steps, and a velvet-lined tray with round cups (names show on hover). Velvet red marks what is selected and the main button. With the room lights off, the paper dims so it doesn't glare.

## Tests

End-to-end tests drive the real built game with the mouse in Chromium (Playwright):

```bash
npx playwright install chromium   # once, if you don't have /usr/bin/chromium (used automatically when present)
npm test                          # builds, serves on :4173, runs tests/game.spec.js
```

What they cover:
- **Catalogue:** there are exactly 20 bauble types and 20 light types, and every one of the ~90 decorations has a tray icon and builds a non-empty 3D object in the scene.
- **Placing:** each of the 20 baubles and 20 lights can be placed from the tray, and the tree really looks different in a screenshot afterwards.
- **Full flow with the mouse:**
  - customise the tree (type, sliders, colour, pot), orbit the camera
  - follow all 5 hints, open and unpack every box
  - drag one item from each category onto the tree, plus a present onto the floor
  - switch light patterns (on one string, then on all), draw a custom light path
  - upload a test image into a flat ornament
  - place toppers and check they snap to the tip and stay unique
  - select, move, rotate, wheel-resize, delete and undo
  - night mode, PNG download, save → reload → load
  - no console errors at any point
- **Validation:** decorations dropped off the tree are refused, and locked categories explain where to look.

## Code map

```
src/main.js            bootstrap (+ window.__game debug/test hook)
src/engine.js          three.js renderer, orbit camera + per-phase framing, bloom, raycast placement/selection, strand paths
src/ui.js              DOM panels: tree controls, hunt checklist, tray, inspector, top bar
src/state.js           game state, undo stack, save/load
src/catalog.js         aggregates the decoration catalogues
src/scene/tree3d.js    procedural instanced 3D tree types + pots
src/scene/room3d.js    the 3D living room, lighting, hiding spots, hints, night mode (+ roomtex.js, util3d.js)
src/ui/boxes.js        box discovery / lid-opening modal
src/deco/*.js          baubles, lights (+ patterns), ornaments (+ ornaments3d.js), toppers, extras, three-utils.js
tests/visual-check.mjs dev helper: renders key states to PNG and prints fps
src/CONTRACTS.md     interfaces between the modules — read this before adding a decoration
```

To add a decoration, add an object to the relevant `src/deco/*.js` array with an `icon()` (2D tray thumbnail) and a `build3d()` (see `CONTRACTS.md`). It then appears in the tray, and its options show up in the inspector automatically.

## Known limitations

- Desktop and mouse first. Touch works for basic dragging, but there's no pinch-zoom and the layout isn't designed for phones.
- Uploaded images are shrunk to 512 px and stored inside the save. Several photos can hit the `localStorage` quota; if that happens, Save says so.
- It needs WebGL. Measured in headless Chromium on an Intel UHD 630: about 42 fps for the bare tree and about 34 fps for a well-decorated tree (day or night); expect better in a normal browser window. Glass decorations use cheap alpha glass rather than true refraction, to keep frame rates up.
- The build is a single ~1 MB HTML file (three.js inlined), so it still opens from `file://`.

import './style.css';
import { state } from './state.js';
import { catalog } from './catalog.js';
import { ROOM_SPOTS } from './scene/room.js';
import { initEngine, getGeom, toClient, itemPos, placeItem, select, strandPath, resample, getImage, ui } from './engine.js';
import { initUI, toast, onSpotClick, setPhase } from './ui.js';

initEngine(document.getElementById('scene'), { onSpotClick, toast });
initUI();

// Test/debug hook: lets Playwright find on-screen positions; the tests still act through the mouse.
window.__game = { state, catalog, ui, getGeom, toClient, itemPos, placeItem, select, setPhase, ROOM_SPOTS, strandPath, resample, getImage };

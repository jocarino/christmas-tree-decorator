import './style.css';
import { state } from './state.js';
import { catalog } from './catalog.js';
import { spotsFor } from './scene/room3d.js';
import * as engine from './engine.js';
import { initUI, toast, onSpotClick, onMiss, setPhase } from './ui.js';

engine.initEngine(document.getElementById('scene'), { onSpotClick, onMiss, toast });
initUI();

// Test/debug hook: lets Playwright find on-screen positions; the tests still act through the mouse.
window.__game = { state, catalog, setPhase, ...engine, get ROOM_SPOTS() { return spotsFor(state.location); } };

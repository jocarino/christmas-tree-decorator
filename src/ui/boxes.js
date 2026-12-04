import './boxes.css';
import { CATEGORIES } from '../state.js';
import { ICONS } from './icons.js';

const PREPOSITION = /^(behind|under|by|in|on|inside|beside|up|near|below)\b/i;
const ICON = 76;

/** Show the "you found a box" modal. Resolves once the player has opened it and pressed Unpack. */
/** While a modal is up the page behind is inert (Tab can't reach it); the returned function undoes that and refocuses. */
export function trapPage() {
  const back = document.activeElement;
  const els = [...document.body.children].filter((e) => !['modal-root', 'toasts'].includes(e.id) && e.tagName !== 'SCRIPT');
  els.forEach((e) => (e.inert = true));
  return () => { els.forEach((e) => (e.inert = false)); if (back?.isConnected) back.focus(); };
}

export function openBox({ category, label = '', types = [] }) {
  return new Promise((resolve) => {
    const root = document.getElementById('modal-root');
    const release = trapPage();
    const cat = CATEGORIES.find((c) => c.id === category);
    const where = PREPOSITION.test(label) ? label : `in ${label}`;
    const shown = types.slice(0, 6);
    const n = types.length;

    root.innerHTML = `
      <div class="bx-backdrop" role="dialog" aria-modal="true" aria-labelledby="bx-title">
        <div class="bx-card">
          <div class="bx-stage">
            <div class="bx-glow"></div>
            <div class="bx-burst"></div>
            <div class="bx-items"></div>
            <div class="bx-box" data-testid="box" role="button" tabindex="0" aria-label="Open the box">
              <div class="bx-lid"><div class="bx-bow"><i></i><i></i></div></div>
              <div class="bx-body"><span class="bx-tag">${ICONS[category] ?? ICONS.extras}</span></div>
            </div>
          </div>
          <div class="bx-label">
            <span class="bx-stamp">Found ${where}</span>
            <h2 id="bx-title">It says <b>${cat?.label ?? category}</b> on the side</h2>
            <p class="bx-tip">Click the box to open it!</p>
            <button class="bx-unpack primary bx-later" data-testid="unpack" disabled>Unpack</button>
          </div>
        </div>
      </div>`;

    const $ = (s) => root.querySelector(s);
    const box = $('.bx-box'), unpack = $('.bx-unpack');
    const canvases = [];
    let raf = 0, opened = false;
    const t0 = performance.now();

    const drawIcons = () => {
      const t = (performance.now() - t0) / 1000;
      for (const cv of canvases) {
        const ctx = cv.getContext('2d'), dpr = cv.width / ICON;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, ICON, ICON);
        ctx.translate(ICON / 2, ICON / 2);
        try { cv._type.icon(ctx, ICON, t); } catch (e) { console.error(e); }
      }
      raf = requestAnimationFrame(drawIcons);
    };

    const open = () => {
      if (opened) return;
      opened = true;
      box.classList.add('open');
      root.querySelector('.bx-card').classList.add('opened');
      $('.bx-tip').style.visibility = 'hidden';
      // sparkles
      const burst = $('.bx-burst');
      for (let i = 0; i < 18; i++) {
        const s = document.createElement('span');
        const a = (i / 18) * Math.PI * 2 + Math.random() * 0.3, d = 90 + Math.random() * 90;
        s.style.setProperty('--dx', `${Math.cos(a) * d}px`);
        s.style.setProperty('--dy', `${Math.sin(a) * d * 0.8 - 40}px`);
        s.style.animationDelay = `${120 + Math.random() * 120}ms`;
        burst.append(s);
      }
      // contents pop out in a fan
      const items = $('.bx-items'), dpr = Math.min(window.devicePixelRatio || 1, 2);
      shown.forEach((type, i) => {
        const cv = document.createElement('canvas');
        cv.width = cv.height = Math.round(ICON * dpr);
        cv._type = type;
        const wrap = document.createElement('div');
        wrap.className = 'bx-item';
        wrap.title = type.name || type.id;
        const k = shown.length > 1 ? i / (shown.length - 1) - 0.5 : 0;
        wrap.style.setProperty('--x', `${k * Math.min(400, shown.length * 86, innerWidth - 100)}px`); // stay on narrow screens
        wrap.style.setProperty('--y', `${-120 - (0.25 - k * k) * 120}px`);
        wrap.style.setProperty('--r', `${k * 24}deg`);
        wrap.style.animationDelay = `${250 + i * 70}ms`;
        wrap.append(cv);
        items.append(wrap);
        canvases.push(cv);
      });
      drawIcons();
      setTimeout(() => {
        const tip = $('.bx-tip'); // same slot, so the card doesn't jump
        tip.className = 'bx-count'; tip.textContent = `${n} decoration${n === 1 ? '' : 's'}!`; tip.style.visibility = '';
        unpack.classList.remove('bx-later');
        unpack.disabled = false;
        unpack.focus();
      }, 250 + shown.length * 70 + 400);
    };

    let closing = false;
    const close = () => {
      if (closing) return; // Escape then Unpack: a second timeout would wipe whatever modal comes next
      closing = true;
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKey);
      root.querySelector('.bx-backdrop').classList.add('closing');
      setTimeout(() => { root.innerHTML = ''; release(); resolve(); }, 180);
    };
    const onKey = (e) => {
      if (!opened && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(); }
      else if (opened && !unpack.disabled && e.key === 'Escape') close();
    };

    box.addEventListener('click', open);
    unpack.addEventListener('click', () => { if (!unpack.disabled) close(); }, { once: true });
    document.addEventListener('keydown', onKey);
    box.focus();
  });
}

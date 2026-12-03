// Line icons for UI chrome (replaces emoji). 24x24, stroke = currentColor.
const S = (p) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;

export const ICONS = {
  moon: S('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>'),
  sun: S('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'),
  undo: S('<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'),
  save: S('<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5"/><path d="M5 19h14"/>'),
  load: S('<path d="M3.5 7.5A1.5 1.5 0 0 1 5 6h4l2 2h8a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5z"/>'),
  photo: S('<path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2l1.5-2h6l1.5 2h2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"/><circle cx="12" cy="13" r="3.3"/>'),
  reset: S('<path d="M4 4v5h5"/><path d="M5 13a7 7 0 1 0 1.8-6.4L4 9"/>'),
  x: S('<path d="M6 6l12 12M18 6L6 18"/>'),
  copy: S('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>'),
  trash: S('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a1.5 1.5 0 0 0 1.5 1.4h7A1.5 1.5 0 0 0 17 19l1-12M9 7V4.5h6V7"/>'),
  arrow: S('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  lock: S('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  search: S('<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>'),
  help: S('<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.5a2.5 2.5 0 0 1 4.8 1c0 1.7-2.4 2-2.4 3.5M12 17h.01"/>'),
  baubles: S('<circle cx="12" cy="14" r="7"/><path d="M10 7h4v-2h-4zM12 5V3"/><path d="M6.5 12.5c3 1.5 8 1.5 11 0" opacity=".7"/>'),
  lights: S('<path d="M12 3a6 6 0 0 0-3.5 10.9V17h7v-3.1A6 6 0 0 0 12 3z"/><path d="M9.5 20.5h5"/>'),
  ornaments: S('<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>'),
  toppers: S('<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>'),
  extras: S('<rect x="4" y="9" width="16" height="11" rx="1.5"/><path d="M3 9h18M12 9v11M12 9c-2-4-6-4-6-1.5S10 9 12 9c2 0 6 .9 6-1.5S14 5 12 9"/>'),
};

/** A sprig of holly for Jingles' notes (story surfaces only, never chrome). */
export const HOLLY = `<svg class="holly" viewBox="0 0 86 70" aria-hidden="true"><path d="M44 30c-6-10-18-14-30-12 4 3 3 7 0 9 5 0 7 3 6 7 3-2 7-1 8 3 2-4 6-5 10-4-2-1-2-2 6-3z" fill="#2f6b3a"/><path d="M46 30c4-11 14-18 27-19-3 3-2 7 1 9-5 1-6 4-5 8-3-1-7 0-7 4-3-3-7-3-10-1 1-1 1-2-6-1z" fill="#3c7c47"/><circle cx="42" cy="33" r="6" fill="#b3262e"/><circle cx="51" cy="34" r="5.5" fill="#c22f37"/><circle cx="46" cy="41" r="5.5" fill="#a11f27"/><circle cx="40" cy="31" r="1.6" fill="#fff" opacity=".6"/></svg>`;

/** `<span class="ico">` holding an icon, for the DOM builders. */
export function ico(name) {
  const s = document.createElement('span');
  s.className = 'ico';
  s.innerHTML = ICONS[name] ?? '';
  return s;
}

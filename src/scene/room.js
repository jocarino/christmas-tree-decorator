// STUB — replaced by the room subagent.
export const ROOM_SPOTS = [
  { id: 'cupboard', label: 'the cupboard', category: 'baubles', x: 80, y: 420, w: 200, h: 380, hint: 'Check the cupboard.' },
  { id: 'attic', label: 'the attic hatch', category: 'lights', x: 1250, y: 0, w: 200, h: 90, hint: 'Look up at the attic hatch.' },
  { id: 'sofa', label: 'behind the sofa', category: 'ornaments', x: 1100, y: 600, w: 380, h: 200, hint: 'Behind the sofa?' },
  { id: 'stairs', label: 'under the stairs', category: 'toppers', x: 300, y: 500, w: 200, h: 300, hint: 'Under the stairs.' },
  { id: 'fireplace', label: 'by the fireplace', category: 'extras', x: 1000, y: 450, w: 150, h: 350, hint: 'By the fire.' },
];
export function drawRoom(ctx) { ctx.fillStyle = '#6b3b2a'; ctx.fillRect(0, 0, 1600, 800); ctx.fillStyle = '#8a5a3a'; ctx.fillRect(0, 800, 1600, 200); }
export function drawRoomGlow() {}
export function drawSpots(ctx, env) {
  for (const s of ROOM_SPOTS) { ctx.strokeStyle = env.spots[s.id] ? '#5f5' : s.id === env.nextSpot ? '#ff5' : '#aaa'; ctx.strokeRect(s.x, s.y, s.w, s.h); }
}

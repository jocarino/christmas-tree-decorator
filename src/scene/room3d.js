// STUB — replaced by the room subagent.
import * as THREE from 'three';
export const ROOM_SPOTS = [
  { id: 'attic', label: 'up in the attic', category: 'lights', hint: 'Grandpa always said the lights live up where the ladder goes… look up!' },
  { id: 'dresser', label: 'the dresser', category: 'baubles', hint: 'Grandma keeps the shiny baubles tucked away with her best china.' },
  { id: 'sofa', label: 'behind the sofa', category: 'ornaments', hint: 'Something rustled behind the comfy old sofa… go and have a look!' },
  { id: 'stairs', label: 'under the stairs', category: 'toppers', hint: 'The star always sleeps in the little cupboard under the stairs.' },
  { id: 'fireplace', label: 'by the fireplace', category: 'extras', hint: 'Warm your toes — then peek beside the crackling fire.' },
];
export function buildRoom() {
  const group = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 7), new THREE.MeshStandardMaterial({ color: '#8a5a3a' }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(8, 3), new THREE.MeshStandardMaterial({ color: '#7a2f2a' }));
  wall.position.set(0, 1.5, -3.5);
  const hemi = new THREE.HemisphereLight('#fff1dd', '#3a2418', 1.4);
  const sun = new THREE.DirectionalLight('#ffe2b8', 1.6); sun.position.set(2, 4, 3); sun.castShadow = true;
  group.add(floor, wall, hemi, sun);
  const spots = {};
  const pos = { attic: [2, 2.95, -1], dresser: [2.8, 0.6, -2.5], sofa: [-2.5, 0.4, 1.5], stairs: [-3, 0.8, -2], fireplace: [2.2, 0.4, -3.1] };
  for (const s of ROOM_SPOTS) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), new THREE.MeshStandardMaterial({ color: '#b08050' }));
    m.position.set(...pos[s.id]); spots[s.id] = m; group.add(m);
  }
  return { group, spots, update(env) { hemi.intensity = 1.4 - env.dark * 1.2; sun.intensity = 1.6 - env.dark * 1.5; } };
}

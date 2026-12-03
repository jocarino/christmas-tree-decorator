// STUB — replaced by the tree subagent.
import * as THREE from 'three';
export const TREE_TYPES = [{ id: 'fir', name: 'Fir', defaults: { color: '#2f6b3a', snow: 0 } }];
export const POTS = [{ id: 'terracotta', name: 'Terracotta pot', defaultColor: '#b5532f' }];
export function buildTree(tree) {
  const height = 1.2 + tree.height * 1.2, maxRadius = 0.45 + tree.width * 0.5, baseY = 0.42, topY = baseY + height;
  const group = new THREE.Group();
  const cone = new THREE.Mesh(new THREE.ConeGeometry(maxRadius, height, 32), new THREE.MeshStandardMaterial({ color: tree.color, roughness: 0.9 }));
  cone.position.y = baseY + height / 2; cone.castShadow = true;
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.22, baseY, 24), new THREE.MeshStandardMaterial({ color: tree.potColor }));
  pot.position.y = baseY / 2;
  group.add(cone, pot);
  return { group, geom: { baseY, topY, height, maxRadius, radiusAt: (v) => maxRadius * Math.max(0, Math.min(1, v)), hitMesh: cone },
    dispose() { cone.geometry.dispose(); cone.material.dispose(); pot.geometry.dispose(); pot.material.dispose(); } };
}

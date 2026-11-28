// Turns the world's block array into one three.js mesh, and builds the sky.
// Every visible face of every solid block becomes two triangles, shaded by
// the direction it faces; crystals and the beacon go into a second, unlit
// mesh so they keep their glow in shadow. Nothing here reads a file.

import { AIR, CRYSTAL, BEACON, colorOf } from './blocks.js';

// Each face: its neighbour offset, its four corners on the unit cube (wound
// counter-clockwise seen from outside) and how much light it catches.
export const FACES = [
  { n: [1, 0, 0], corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], shade: 0.82 },
  { n: [-1, 0, 0], corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], shade: 0.74 },
  { n: [0, 1, 0], corners: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], shade: 1.0 },
  { n: [0, -1, 0], corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], shade: 0.5 },
  { n: [0, 0, 1], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], shade: 0.9 },
  { n: [0, 0, -1], corners: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]], shade: 0.66 },
];

const GLOWING = new Set([CRYSTAL, BEACON]);

function emptyBuffers() {
  return { position: [], normal: [], color: [], index: [] };
}

function pushFace(buffers, face, x, y, z, rgb) {
  const base = buffers.position.length / 3;
  for (const [cx, cy, cz] of face.corners) {
    buffers.position.push(x + cx, y + cy, z + cz);
    buffers.normal.push(face.n[0], face.n[1], face.n[2]);
    buffers.color.push(rgb[0] * face.shade, rgb[1] * face.shade, rgb[2] * face.shade);
  }
  buffers.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

function toGeometry(buffers) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(buffers.position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(buffers.normal, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(buffers.color, 3));
  geometry.setIndex(buffers.index);
  geometry.computeBoundingSphere();
  return geometry;
}

// One pass over the block array: a face is drawn only when the block beside
// it is not solid, so the inside of both islands costs nothing.
export function buildWorldMeshes(world) {
  const solidStore = emptyBuffers();
  const glowStore = emptyBuffers();
  const { sx, sy, sz } = world;

  for (let y = 0; y < sy; y += 1) {
    for (let z = 0; z < sz; z += 1) {
      for (let x = 0; x < sx; x += 1) {
        const id = world.get(x, y, z);
        if (id === AIR) continue;
        const target = GLOWING.has(id) ? glowStore : solidStore;
        for (const face of FACES) {
          const neighbour = world.get(x + face.n[0], y + face.n[1], z + face.n[2]);
          if (neighbour !== AIR) continue;
          pushFace(target, face, x, y, z, colorOf(id));
        }
      }
    }
  }

  const group = new THREE.Group();
  group.name = 'world';

  const solid = new THREE.Mesh(
    toGeometry(solidStore),
    new THREE.MeshLambertMaterial({ vertexColors: true }),
  );
  solid.name = 'islands';
  group.add(solid);

  const glow = new THREE.Mesh(
    toGeometry(glowStore),
    new THREE.MeshBasicMaterial({ vertexColors: true }),
  );
  glow.name = 'crystals-and-beacon';
  group.add(glow);

  return { group, solid, glow };
}

// A cheap vertical sky gradient: a big inward-facing sphere, no image file.
export function buildSky() {
  const geometry = new THREE.SphereGeometry(400, 16, 12);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color(0x2f6fb0) },
      middle: { value: new THREE.Color(0x8ec9e8) },
      bottom: { value: new THREE.Color(0xd7efd9) },
    },
    vertexShader: 'varying float vH; void main(){ vH = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader:
      'uniform vec3 top; uniform vec3 middle; uniform vec3 bottom; varying float vH;' +
      'void main(){ float h = clamp(vH * 0.5 + 0.5, 0.0, 1.0);' +
      'vec3 c = h < 0.5 ? mix(bottom, middle, h * 2.0) : mix(middle, top, (h - 0.5) * 2.0);' +
      'gl_FragColor = vec4(c, 1.0); }',
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'sky';
  return mesh;
}

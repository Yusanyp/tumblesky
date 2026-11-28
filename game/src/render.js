// Turns the world's block array into one three.js mesh, and builds the sky.
// Every visible face of every solid block becomes two triangles, shaded by
// the direction it faces; crystals and the beacon go into a second, unlit
// mesh so they keep their glow in shadow. Faces sample a 16px-per-block
// texture atlas that is painted here, pixel by pixel: nothing reads a file.

import {
  AIR, MEADOW, SOIL, STONE, BARK, CANOPY, SAND, SKYMOSS, CRYSTAL, BEACON, FLIP, colorOf,
} from './blocks.js';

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

// ---------------------------------------------------------------------------
// Procedural block texture atlas
//
// One 16x16 grey tile per block id, laid out four to a row. The pixels only
// vary brightness; the block's own colour and the face shade still come from
// the vertex colours, so a tile is a grain, not a colour. Nearest filtering
// keeps the pixels crisp, the way the rest of the game is drawn.

const TILE = 16;
const ATLAS_COLS = 4;
const ATLAS_ROWS = 3;
const PAD = 0.5 / TILE; // half a texel inset, so tiles never bleed
const FACE_UV = [[0, 0], [1, 0], [1, 1], [0, 1]];

let atlasTexture = null;

function hash2(x, y, salt) {
  let n = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(salt + 1, 2246822519);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

// A brightness multiplier per tile pixel: the grain of each block kind.
function shadeFor(id, x, y, n) {
  switch (id) {
    case MEADOW: {
      const blade = (x * 3 + y * 5) % 11 === 0 ? 1.16 : 1;
      const band = y % 4 === 0 ? 0.92 : 1;
      return (0.92 + n * 0.16) * blade * band;
    }
    case SOIL:
      return 0.84 + n * 0.24 + ((x * 7 + y * 3) % 13 === 0 ? -0.16 : 0);
    case STONE:
      return 0.88 + n * 0.18 - ((x * 5 + y * 2) % 17 === 0 ? 0.18 : 0);
    case BARK:
      return 0.78 + (x % 3 === 0 ? 0.2 : 0.02) + n * 0.14;
    case CANOPY: {
      const blob = Math.sin(x * 1.9) * Math.cos(y * 1.4);
      return 0.86 + n * 0.16 + blob * 0.09;
    }
    case SAND:
      return 0.94 + n * 0.1 + (n > 0.9 ? 0.08 : 0);
    case SKYMOSS:
      return 0.9 + n * 0.18 + ((x + y) % 9 === 0 ? 0.1 : 0);
    case CRYSTAL: {
      const facet = Math.abs(((x + y) % 9) - 4) / 4;
      return 0.86 + facet * 0.4 + n * 0.06;
    }
    case BEACON: {
      const glow = Math.max(0, 1 - Math.hypot(x - 7.5, y - 7.5) / 10);
      return 0.88 + glow * 0.32 + n * 0.08;
    }
    case FLIP: {
      const ring = Math.abs(Math.hypot(x - 7.5, y - 7.5) - 5.2) < 1.2 ? 1.24 : 0.94;
      return ring + n * 0.08;
    }
    default:
      return 0.9 + n * 0.2;
  }
}

function buildAtlasTexture() {
  if (atlasTexture) return atlasTexture;
  const canvas = document.createElement('canvas');
  canvas.width = TILE * ATLAS_COLS;
  canvas.height = TILE * ATLAS_ROWS;
  const ctx = canvas.getContext('2d');
  for (let id = 0; id < ATLAS_COLS * ATLAS_ROWS; id += 1) {
    const col = id % ATLAS_COLS;
    const row = Math.floor(id / ATLAS_COLS);
    for (let y = 0; y < TILE; y += 1) {
      for (let x = 0; x < TILE; x += 1) {
        const shade = Math.max(
          0.5,
          Math.min(1.3, shadeFor(id, x, y, hash2(x, y, id * 17 + 3))),
        );
        const value = Math.round(255 * shade);
        ctx.fillStyle = `rgb(${value}, ${value}, ${value})`;
        ctx.fillRect(col * TILE + x, row * TILE + y, 1, 1);
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  atlasTexture = texture;
  return texture;
}

// The atlas tile for a block id, in UV space. Canvas rows run top down and the
// texture is flipped on upload, so row 0 sits at v = 1.
function tileUv(id, u, v) {
  const col = id % ATLAS_COLS;
  const row = Math.floor(id / ATLAS_COLS);
  const padU = PAD / ATLAS_COLS;
  const padV = PAD / ATLAS_ROWS;
  return [
    col / ATLAS_COLS + padU + (u * (1 - 2 * PAD)) / ATLAS_COLS,
    1 - (row + 1) / ATLAS_ROWS + padV + (v * (1 - 2 * PAD)) / ATLAS_ROWS,
  ];
}

function emptyBuffers() {
  return { position: [], normal: [], color: [], uv: [], index: [] };
}

function pushFace(buffers, face, x, y, z, rgb, id) {
  const base = buffers.position.length / 3;
  face.corners.forEach(([cx, cy, cz], i) => {
    buffers.position.push(x + cx, y + cy, z + cz);
    buffers.normal.push(face.n[0], face.n[1], face.n[2]);
    buffers.color.push(rgb[0] * face.shade, rgb[1] * face.shade, rgb[2] * face.shade);
    buffers.uv.push(...tileUv(id, FACE_UV[i][0], FACE_UV[i][1]));
  });
  buffers.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

function toGeometry(buffers) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(buffers.position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(buffers.normal, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(buffers.color, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(buffers.uv, 2));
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
          pushFace(target, face, x, y, z, colorOf(id), id);
        }
      }
    }
  }

  const group = new THREE.Group();
  group.name = 'world';

  const atlas = buildAtlasTexture();

  const solid = new THREE.Mesh(
    toGeometry(solidStore),
    new THREE.MeshLambertMaterial({ vertexColors: true, map: atlas }),
  );
  solid.name = 'islands';
  group.add(solid);

  const glow = new THREE.Mesh(
    toGeometry(glowStore),
    new THREE.MeshBasicMaterial({ vertexColors: true, map: atlas }),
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

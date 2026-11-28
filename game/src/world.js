// The world Tumblesky stands in: one floating column of blocks holding two
// islands. Below, a meadow island with trees and beaches; above, a second
// island grown upside down so its turf is on its underside. The gap between
// them (~22 blocks of open sky) is where the gravity flip carries the player.
//
// Everything is deterministic from the seed, so a screenshot scene can name a
// seed and get the same islands back.

import { AIR, MEADOW, SOIL, STONE, BARK, CANOPY, SAND, SKYMOSS, CRYSTAL, BEACON, FLIP } from './blocks.js';

export const WORLD_SIZE = { x: 48, y: 64, z: 48 };

const GROUND_TOP = 19; // highest block of the lower island's middle
const SKY_BOTTOM = 42; // lowest block of the hanging island (its walking surface)

// Small deterministic PRNG (mulberry32) so the same seed always makes the
// same islands and tree placement.
function rng(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Radius of an island in a given direction: a circle with two gentle waves,
// so the shoreline is not a perfect ring.
function shoreRadius(base, angle, phase) {
  return base + Math.sin(angle * 3 + phase) * 1.6 + Math.sin(angle * 5 + phase * 2.3) * 0.9;
}

export class World {
  constructor(seed = 1) {
    this.seed = seed;
    this.sx = WORLD_SIZE.x;
    this.sy = WORLD_SIZE.y;
    this.sz = WORLD_SIZE.z;
    this.data = new Uint8Array(this.sx * this.sy * this.sz);
    this.spawn = { x: this.sx / 2 + 0.5, y: GROUND_TOP + 2.2, z: this.sz / 2 + 0.5 };
    this.crystals = [];
    this.beacon = null;
    this.flipShrine = null;
    this.generate();
  }

  index(x, y, z) {
    return (y * this.sz + z) * this.sx + x;
  }

  inside(x, y, z) {
    return x >= 0 && y >= 0 && z >= 0 && x < this.sx && y < this.sy && z < this.sz;
  }

  get(x, y, z) {
    if (!this.inside(x, y, z)) return AIR;
    return this.data[this.index(x, y, z)];
  }

  set(x, y, z, id) {
    if (!this.inside(x, y, z)) return;
    this.data[this.index(x, y, z)] = id;
  }

  generate() {
    this.buildLowerIsland();
    this.buildHangingIsland();
    this.plantTrees();
    this.hangCrystals();
    this.carveBeaconShrine();
    this.buildFlipShrine();
  }

  buildLowerIsland() {
    const cx = (this.sx - 1) / 2;
    const cz = (this.sz - 1) / 2;
    const random = rng(this.seed * 7 + 1);
    for (let x = 0; x < this.sx; x += 1) {
      for (let z = 0; z < this.sz; z += 1) {
        const dx = x - cx;
        const dz = z - cz;
        const distance = Math.hypot(dx, dz);
        const radius = shoreRadius(12.5, Math.atan2(dz, dx), 1.7);
        const t = distance / radius;
        if (t > 1) continue;
        // The middle sits a little higher than the shore, so the island
        // reads as a mound rather than a disc.
        const top = Math.round(GROUND_TOP - Math.pow(t, 2) * 2.5);
        const depth = 4 + Math.round(random() * 4 + (1 - t) * 5);
        const beach = t > 0.82;
        for (let y = top; y > top - depth; y -= 1) {
          let block = STONE;
          if (y === top) block = beach ? SAND : MEADOW;
          else if (y > top - 3) block = beach ? SAND : SOIL;
          this.set(x, y, z, block);
        }
      }
    }
  }

  buildHangingIsland() {
    const cx = (this.sx - 1) / 2;
    const cz = (this.sz - 1) / 2;
    const random = rng(this.seed * 13 + 5);
    for (let x = 0; x < this.sx; x += 1) {
      for (let z = 0; z < this.sz; z += 1) {
        const dx = x - cx + 2;
        const dz = z - cz - 1;
        const distance = Math.hypot(dx, dz);
        const radius = shoreRadius(10.5, Math.atan2(dz, dx), 4.1);
        const t = distance / radius;
        if (t > 1) continue;
        // Upside down: the turf is the lowest layer and the rock rises above it.
        const depth = 3 + Math.round(random() * 3 + (1 - t) * 4);
        for (let y = SKY_BOTTOM; y < SKY_BOTTOM + depth; y += 1) {
          let block = STONE;
          if (y === SKY_BOTTOM) block = SKYMOSS;
          else if (y < SKY_BOTTOM + 3) block = SOIL;
          this.set(x, y, z, block);
        }
      }
    }
    // A few stalactite spikes hanging off the rim, so the island visibly
    // points down even before any crystal is placed.
    for (let i = 0; i < 9; i += 1) {
      const angle = (i / 9) * Math.PI * 2 + random();
      const r = 7.5 + random() * 2;
      const x = Math.round(cx + Math.cos(angle) * r);
      const z = Math.round(cz + Math.sin(angle) * r);
      if (this.get(x, SKY_BOTTOM, z) === AIR) continue;
      const length = 1 + Math.round(random() * 3);
      for (let k = 1; k <= length; k += 1) this.set(x, SKY_BOTTOM - k, z, STONE);
    }
  }

  plantTrees() {
    const cx = this.sx / 2;
    const cz = this.sz / 2;
    const random = rng(this.seed * 31 + 9);
    const spots = [];
    let attempts = 0;
    while (spots.length < 5 && attempts < 200) {
      attempts += 1;
      const angle = random() * Math.PI * 2;
      const r = 2 + random() * 7;
      const x = Math.round(cx + Math.cos(angle) * r);
      const z = Math.round(cz + Math.sin(angle) * r);
      if (spots.some(([sx, sz]) => Math.hypot(sx - x, sz - z) < 4)) continue;
      spots.push([x, z]);
      this.growTree(x, z, 4 + Math.round(random() * 2));
    }
  }

  growTree(x, z, height) {
    const ground = this.surfaceAt(x, z);
    const base = ground + 1;
    if (ground < 0 || this.get(x, ground, z) !== MEADOW) return;
    for (let k = 0; k < height; k += 1) this.set(x, base + k, z, BARK);
    const crown = base + height;
    for (let ox = -2; ox <= 2; ox += 1) {
      for (let oz = -2; oz <= 2; oz += 1) {
        for (let oy = -1; oy <= 1; oy += 1) {
          const spread = Math.abs(ox) + Math.abs(oz) + Math.abs(oy);
          if (spread > 3) continue;
          if (spread === 3 && (ox === 0 || oz === 0 || oy === 0)) continue;
          if (this.get(x + ox, crown + oy, z + oz) === AIR) {
            this.set(x + ox, crown + oy, z + oz, CANOPY);
          }
        }
      }
    }
    this.set(x, crown + 1, z, CANOPY);
  }

  hangCrystals() {
    const cx = this.sx / 2;
    const cz = this.sz / 2;
    const random = rng(this.seed * 47 + 3);
    let placed = 0;
    let attempts = 0;
    // Six crystals: the whole run's objective lives in this list.
    while (placed < 6 && attempts < 400) {
      attempts += 1;
      const angle = random() * Math.PI * 2;
      const r = 2.5 + random() * 6;
      const x = Math.round(cx + Math.cos(angle) * r);
      const z = Math.round(cz + Math.sin(angle) * r);
      const y = SKY_BOTTOM - 1;
      if (this.get(x, SKY_BOTTOM, z) !== SKYMOSS) continue;
      if (this.get(x, y, z) !== AIR) continue;
      if (this.crystals.some((c) => Math.hypot(c.x - x, c.z - z) < 3)) continue;
      this.set(x, y, z, CRYSTAL);
      this.crystals.push({ x, y, z, taken: false });
      placed += 1;
    }
  }

  // Highest solid block in a column. The search starts below the hanging
  // island and its crystals/stalactites, so it always finds the lower island's
  // own surface rather than something hanging above it.
  surfaceAt(x, z, from = 36) {
    for (let y = from; y >= 0; y -= 1) {
      if (this.get(x, y, z) !== AIR) return y;
    }
    return -1;
  }

  // A small stone platform with a beacon at the lower island's middle. The
  // beacon itself only lights up once all six crystals are home.
  carveBeaconShrine() {
    const x = Math.round(this.sx / 2);
    const z = Math.round(this.sz / 2);
    const top = this.surfaceAt(x, z);
    for (let ox = -2; ox <= 2; ox += 1) {
      for (let oz = -2; oz <= 2; oz += 1) {
        if (Math.abs(ox) + Math.abs(oz) > 3) continue;
        this.set(x + ox, top, z + oz, STONE);
      }
    }
    this.set(x, top + 1, z, BEACON);
    this.beacon = { x, y: top + 1, z };

    // Spawn on open ground a few blocks off the shrine, facing it.
    const spawnX = x + 5;
    const spawnZ = z + 5;
    const spawnTop = this.surfaceAt(spawnX, spawnZ, top);
    this.spawn = { x: spawnX + 0.5, y: spawnTop + 1.02, z: spawnZ + 0.5 };
  }

  // The Flip Shrine: a small stone platform with a glowing violet plate in its
  // middle and four capped posts around it. Walking on the plate reverses the
  // player's gravity, the same as pressing G, so the twist can be found by
  // exploring the meadow as well as by reading the controls.
  buildFlipShrine() {
    const cx = Math.round(this.sx / 2);
    const cz = Math.round(this.sz / 2);
    const x = cx - 9;
    const z = cz + 3;
    const width = 2;

    let platformTop = 0;
    for (let ox = -width; ox <= width; ox += 1) {
      for (let oz = -width; oz <= width; oz += 1) {
        platformTop = Math.max(platformTop, this.surfaceAt(x + ox, z + oz));
      }
    }
    const plateY = platformTop + 1;

    for (let ox = -width; ox <= width; ox += 1) {
      for (let oz = -width; oz <= width; oz += 1) {
        const top = this.surfaceAt(x + ox, z + oz);
        // Fill from the local ground up to the platform so the shrine never
        // floats, then clear the air above it of trees and canopy.
        for (let y = top + 1; y < plateY; y += 1) this.set(x + ox, y, z + oz, STONE);
        for (let y = plateY + 1; y <= plateY + 5; y += 1) this.set(x + ox, y, z + oz, AIR);
        this.set(x + ox, plateY, z + oz, STONE);
      }
    }

    // The plate the player steps on, and four glowing posts that mark it from
    // a distance.
    this.set(x, plateY, z, FLIP);
    for (const [ox, oz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
      this.set(x + ox, plateY + 1, z + oz, STONE);
      this.set(x + ox, plateY + 2, z + oz, STONE);
      this.set(x + ox, plateY + 3, z + oz, FLIP);
    }

    this.flipShrine = { x, y: plateY, z };
  }
}

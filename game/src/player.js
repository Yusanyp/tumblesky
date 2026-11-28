// The player: a 0.6 x 1.8 x 0.6 box with a first-person camera on top.
// Movement, jumping and voxel collision live here; the gravity flip in
// gravity.js only has to change which way this box is pulled.

import { isSolid } from './blocks.js';

const HALF = 0.3; // half width of the collision box
const HEIGHT = 1.8;
const EYE = 1.62; // camera height above the feet
const WALK = 4.6;
const GRAVITY = 24;
const JUMP = 8.0;
const MAX_FALL = 26;

export class Player {
  constructor(world) {
    this.world = world;
    this.x = world.spawn.x;
    this.y = world.spawn.y;
    this.z = world.spawn.z;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yaw = 0;
    this.pitch = 0;
    this.onGround = false;
    this.gravitySign = -1; // -1 falls down, +1 falls up once gravity.js flips it
    this.eye = EYE;
    this.reset(world.spawn);
  }

  reset(spot) {
    this.x = spot.x;
    this.y = spot.y;
    this.z = spot.z;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.onGround = false;
  }

  get cameraY() {
    return this.gravitySign < 0 ? this.y + EYE : this.y + HEIGHT - EYE;
  }

  // Any part of the box overlapping a solid block?
  collides(x, y, z) {
    const minX = Math.floor(x - HALF);
    const maxX = Math.floor(x + HALF);
    const minY = Math.floor(y + 0.001);
    const maxY = Math.floor(y + HEIGHT - 0.001);
    const minZ = Math.floor(z - HALF);
    const maxZ = Math.floor(z + HALF);
    for (let by = minY; by <= maxY; by += 1) {
      for (let bz = minZ; bz <= maxZ; bz += 1) {
        for (let bx = minX; bx <= maxX; bx += 1) {
          if (isSolid(this.world.get(bx, by, bz))) return true;
        }
      }
    }
    return false;
  }

  // Called each frame with the WASD direction (already normalised, in world
  // space) and whether jump was pressed.
  step(dt, wishX, wishZ, jump) {
    const accel = this.onGround ? 12 : 6;
    this.vx += (wishX * WALK - this.vx) * Math.min(1, accel * dt);
    this.vz += (wishZ * WALK - this.vz) * Math.min(1, accel * dt);

    let jumped = false;
    if (jump && this.onGround) {
      this.vy = JUMP * -this.gravitySign;
      this.onGround = false;
      jumped = true;
    }

    this.vy += GRAVITY * this.gravitySign * dt;
    if (this.vy * this.gravitySign > MAX_FALL) this.vy = MAX_FALL * this.gravitySign;

    this.moveAxis('x', this.vx * dt);
    this.moveAxis('z', this.vz * dt);
    this.onGround = false;
    this.moveAxis('y', this.vy * dt);
    return jumped;
  }

  // Move on one axis, then push back out of whatever solid block we entered.
  moveAxis(axis, amount) {
    if (amount === 0) return;
    const before = { x: this.x, y: this.y, z: this.z };
    this[axis] += amount;
    if (!this.collides(this.x, this.y, this.z)) return;

    // Step back out to the block boundary the movement crossed. Going down,
    // the feet stand on top of the block they entered; going up, the head
    // stops under the block it entered.
    if (axis === 'y') {
      const up = amount > 0;
      this.y = up
        ? Math.floor(this.y + HEIGHT) - HEIGHT - 0.0001
        : Math.floor(this.y) + 1 + 0.0001;
      // A fast fall can pass through more than one block; climb back out.
      let guard = 0;
      while (this.collides(this.x, this.y, this.z) && guard < 8) {
        this.y += up ? -1 : 1;
        guard += 1;
      }
      this.vy = 0;
      if (up ? this.gravitySign > 0 : this.gravitySign < 0) this.onGround = true;
    } else {
      const sign = Math.sign(amount);
      const edge = axis === 'x'
        ? (sign > 0 ? Math.floor(this.x + HALF) - HALF - 0.0001 : Math.floor(this.x - HALF) + 1 + HALF + 0.0001)
        : (sign > 0 ? Math.floor(this.z + HALF) - HALF - 0.0001 : Math.floor(this.z - HALF) + 1 + HALF + 0.0001);
      this[axis] = edge;
      if (this.collides(this.x, this.y, this.z)) {
        // A corner of the box is still inside: keep the old position.
        this[axis] = before[axis];
      }
      if (axis === 'x') this.vx = 0;
      else this.vz = 0;
    }
  }
}

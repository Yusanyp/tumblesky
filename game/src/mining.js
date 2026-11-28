// Digging and building: a voxel raycast from the camera, and the two small
// edits it makes to the world. The renderer is told to rebuild its mesh by
// main.js after either one; this file only touches the block array.

import { AIR, isSolid } from './blocks.js';

const REACH = 6.5;

// Walk the voxel grid from origin along direction until a solid block is hit.
// Returns the block and the face normal pointing back toward the player, so a
// right click can place against the face the crosshair is resting on.
export function raycastVoxel(world, origin, direction, maxDistance = REACH) {
  let x = Math.floor(origin.x);
  let y = Math.floor(origin.y);
  let z = Math.floor(origin.z);

  const stepX = direction.x > 0 ? 1 : -1;
  const stepY = direction.y > 0 ? 1 : -1;
  const stepZ = direction.z > 0 ? 1 : -1;

  const deltaX = Math.abs(1 / direction.x);
  const deltaY = Math.abs(1 / direction.y);
  const deltaZ = Math.abs(1 / direction.z);

  let maxX = (stepX > 0 ? x + 1 - origin.x : origin.x - x) * deltaX;
  let maxY = (stepY > 0 ? y + 1 - origin.y : origin.y - y) * deltaY;
  let maxZ = (stepZ > 0 ? z + 1 - origin.z : origin.z - z) * deltaZ;

  let normal = [0, 0, 0];
  let distance = 0;

  // A generous bound on steps: the ray can cross at most 3 blocks per unit.
  for (let i = 0; i < 64 && distance <= maxDistance; i += 1) {
    const id = world.get(x, y, z);
    if (isSolid(id)) {
      return { x, y, z, id, normal, distance };
    }
    if (maxX < maxY && maxX < maxZ) {
      x += stepX;
      distance = maxX;
      maxX += deltaX;
      normal = [-stepX, 0, 0];
    } else if (maxY < maxZ) {
      y += stepY;
      distance = maxY;
      maxY += deltaY;
      normal = [0, -stepY, 0];
    } else {
      z += stepZ;
      distance = maxZ;
      maxZ += deltaZ;
      normal = [0, 0, -stepZ];
    }
  }
  return null;
}

// Remove one block. Beacons are permanent landmarks and cannot be mined.
export function breakBlock(world, x, y, z) {
  const id = world.get(x, y, z);
  if (id === AIR) return null;
  world.set(x, y, z, AIR);
  return id;
}

// Would a block at (x, y, z) overlap the player's 0.6 x 1.8 x 0.6 box?
export function blockIntersectsPlayer(player, x, y, z) {
  const half = 0.3;
  return (
    x + 1 > player.x - half &&
    x < player.x + half &&
    y + 1 > player.y &&
    y < player.y + 1.8 &&
    z + 1 > player.z - half &&
    z < player.z + half
  );
}

// Place a block if the spot is empty, inside the world, and clear of the
// player. Returns true when the world changed.
export function placeBlock(world, player, x, y, z, id) {
  if (id === AIR || !world.inside(x, y, z)) return false;
  if (world.get(x, y, z) !== AIR) return false;
  if (blockIntersectsPlayer(player, x, y, z)) return false;
  world.set(x, y, z, id);
  return true;
}

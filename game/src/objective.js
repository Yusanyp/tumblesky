// The run's goal: bring home all six Sky Crystals. Each crystal hangs under
// the upside-down island; mining one counts it, and the Beacon lights when the
// sixth is home. This file owns only that count, never the meshes or the HUD.

export class SkyObjective {
  constructor(total) {
    this.total = total;
    this.collected = 0;
    this.won = false;
  }

  reset(total) {
    this.total = total;
    this.collected = 0;
    this.won = false;
  }

  // If a world crystal still hangs at this block, mark it taken. Returns true
  // for a new crystal, false for ordinary stone or one already collected.
  takeCrystal(world, x, y, z) {
    const crystal = world.crystals.find(
      (c) => !c.taken && c.x === x && c.y === y && c.z === z,
    );
    if (!crystal) return false;
    crystal.taken = true;
    this.collected += 1;
    if (this.collected >= this.total) {
      this.collected = this.total;
      this.won = true;
    }
    return true;
  }
}

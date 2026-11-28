// The player's hearts. Falling off the islands into the void costs one; with
// the last heart gone the run is lost. Like objective.js this file owns only
// the count, never the HUD or the meshes.

export const MAX_HEARTS = 5;

export class Health {
  constructor(max = MAX_HEARTS) {
    this.max = max;
    this.hearts = max;
    this.lost = false;
  }

  reset() {
    this.hearts = this.max;
    this.lost = false;
  }

  // Take one or more hearts. Returns true while there is still one left.
  hurt(amount = 1) {
    if (this.lost) return false;
    this.hearts = Math.max(0, this.hearts - amount);
    if (this.hearts === 0) this.lost = true;
    return !this.lost;
  }
}

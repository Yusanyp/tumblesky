// Gravity's flip: the one rule Tumblesky bends. G flips it at any time, and
// stepping onto the Flip Shrine's violet plate flips it too. A short cooldown
// keeps a shrine landing from firing more than once per touch.

export class GravityFlip {
  constructor(player, onFlip) {
    this.player = player;
    this.onFlip = onFlip;
    this.cooldown = 0;
    this.touchingShrine = false;
  }

  flip(source = 'key') {
    if (this.cooldown > 0) return false;
    this.player.gravitySign *= -1;
    // A nudge in the new direction so the move is felt at once.
    this.player.vy = 6.5 * this.player.gravitySign;
    this.player.onGround = false;
    this.cooldown = 0.9;
    this.onFlip?.(source, this.player.gravitySign);
    return true;
  }

  // Is the player standing on the shrine's plate, right side up?
  onShrine(world) {
    const shrine = world.flipShrine;
    if (!shrine || this.player.gravitySign > 0 || !this.player.onGround) return false;
    return (
      Math.floor(this.player.x) === shrine.x &&
      Math.floor(this.player.z) === shrine.z &&
      Math.floor(this.player.y - 0.02) === shrine.y
    );
  }

  update(dt, world) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    const touching = this.onShrine(world);
    if (touching && !this.touchingShrine && this.cooldown === 0) this.flip('shrine');
    this.touchingShrine = touching;
  }

  reset() {
    this.cooldown = 0;
    this.touchingShrine = false;
  }
}

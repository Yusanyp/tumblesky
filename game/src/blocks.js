// The nine block kinds Tumblesky's two islands are made of. Ids are what
// world.js stores in its flat array and what mining.js will take and place.
// Colours are this game's own palette: no texture is copied from anywhere,
// every face is drawn from these numbers (see render.js).

export const AIR = 0;
export const MEADOW = 1; // the lower island's turf
export const SOIL = 2; // brown soil under the turf
export const STONE = 3; // grey bedrock of both islands
export const BARK = 4; // tree trunks
export const CANOPY = 5; // leaf clusters
export const SAND = 6; // the lower island's beaches
export const SKYMOSS = 7; // the hanging island's underside turf
export const CRYSTAL = 8; // sky crystal, grows downward off the upper island
export const BEACON = 9; // the shrine that ends the run
export const FLIP = 10; // the Flip Shrine's glowing plate, which reverses gravity

export const BLOCKS = [
  { id: AIR, name: 'air', solid: false, color: [0, 0, 0] },
  { id: MEADOW, name: 'meadow', solid: true, color: [0.42, 0.78, 0.38] },
  { id: SOIL, name: 'soil', solid: true, color: [0.55, 0.38, 0.26] },
  { id: STONE, name: 'stone', solid: true, color: [0.44, 0.48, 0.55] },
  { id: BARK, name: 'bark', solid: true, color: [0.62, 0.42, 0.24] },
  { id: CANOPY, name: 'canopy', solid: true, color: [0.2, 0.55, 0.34] },
  { id: SAND, name: 'sand', solid: true, color: [0.91, 0.84, 0.63] },
  { id: SKYMOSS, name: 'skymoss', solid: true, color: [0.55, 0.83, 0.78] },
  { id: CRYSTAL, name: 'crystal', solid: true, color: [0.42, 0.86, 1.0] },
  { id: BEACON, name: 'beacon', solid: true, color: [1.0, 0.79, 0.34] },
  { id: FLIP, name: 'flip', solid: true, color: [0.78, 0.5, 1.0] },
];

// The six kinds the player can place from the hotbar (1-6).
export const HOTBAR = [MEADOW, SOIL, STONE, SAND, BARK, CRYSTAL];

export function isSolid(id) {
  return id !== AIR && BLOCKS[id] !== undefined && BLOCKS[id].solid;
}

export function colorOf(id) {
  return BLOCKS[id].color;
}

export function labelOf(id) {
  const name = BLOCKS[id].name;
  return name.charAt(0).toUpperCase() + name.slice(1);
}

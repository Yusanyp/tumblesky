// Tumblesky's boot and loop: build the renderer, the two-island world, the
// player and the camera, then run the title screen until Play is pressed and
// the game proper after that. Mining, the gravity flip and the crystal hunt
// hang off this loop in their own files.

import { World } from './world.js';
import { Player } from './player.js';
import { buildWorldMeshes, buildSky } from './render.js';
import { HOTBAR, BEACON, FLIP, CRYSTAL, colorOf, labelOf } from './blocks.js';
import { raycastVoxel, breakBlock, placeBlock } from './mining.js';
import { GravityFlip } from './gravity.js';
import { SkyObjective } from './objective.js';
import { Health } from './health.js';
import { playSound } from './sounds.js';

const SEED = 7;
const REACH = 6.5;

const stage = document.getElementById('stage');
const title = document.getElementById('title');
const playButton = document.getElementById('play');
const winPanel = document.getElementById('win');
const againButton = document.getElementById('again');
const losePanel = document.getElementById('lose');
const retryButton = document.getElementById('retry');
const hud = document.getElementById('hud');
const hotbarEl = document.getElementById('hotbar');
const crystalCountEl = document.getElementById('crystal-count');
const goalEl = document.getElementById('goal');
const heartsEl = document.getElementById('hearts');
const gravityPill = document.getElementById('gravity-pill');
const gravityArrow = document.getElementById('gravity-arrow');
const gravityLabel = document.getElementById('gravity-label');
const flipFlash = document.getElementById('flipflash');
const hurtFlash = document.getElementById('hurtflash');

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = false;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xa9d9ea, 70, 210);

const camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.1, 800);
camera.rotation.order = 'YXZ';

scene.add(buildSky());

const sun = new THREE.DirectionalLight(0xfff3d6, 0.85);
sun.position.set(60, 110, 40);
scene.add(sun);
scene.add(new THREE.AmbientLight(0xbcd8e8, 0.72));
// A cooler fill from below, so the hanging island's underside is not black.
const bounce = new THREE.DirectionalLight(0x9fd8ff, 0.35);
bounce.position.set(-40, -80, -20);
scene.add(bounce);

// The Beacon's reward: a gold beam and a point light, dark until the sixth
// crystal is home.
const beaconBeam = new THREE.Mesh(
  new THREE.CylinderGeometry(0.46, 0.9, 120, 10, 1, true),
  new THREE.MeshBasicMaterial({
    color: 0xffd36a,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }),
);
beaconBeam.visible = false;
scene.add(beaconBeam);
const beaconLight = new THREE.PointLight(0xffcf7a, 0, 34, 1.6);
scene.add(beaconLight);

// A thin wireframe box around the block under the crosshair.
const highlight = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.012, 1.012, 1.012)),
  new THREE.LineBasicMaterial({ color: 0xeafcff, transparent: true, opacity: 0.6 }),
);
highlight.visible = false;
scene.add(highlight);

let world;
let islands;
let player;
let gravity;
let objective;
let health;

const game = {
  mode: 'title', // title | play | won | lost
  time: 0,
  pointerLocked: false,
  freeLook: false,
  selected: 0,
};

// ---------------------------------------------------------------------------
// Session setup

function refreshWorldMesh() {
  if (islands) {
    scene.remove(islands.group);
    for (const mesh of [islands.solid, islands.glow]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
  islands = buildWorldMeshes(world);
  scene.add(islands.group);
}

function placeBeaconFx() {
  const beacon = world.beacon;
  beaconBeam.position.set(beacon.x + 0.5, beacon.y + 1 + 60, beacon.z + 0.5);
  beaconLight.position.set(beacon.x + 0.5, beacon.y + 2, beacon.z + 0.5);
  beaconBeam.visible = false;
  beaconLight.intensity = 0;
}

function createSession() {
  world = new World(SEED);
  refreshWorldMesh();
  placeBeaconFx();

  player = new Player(world);
  player.yaw = Math.PI / 4;
  gravity = new GravityFlip(player, (source) => {
    flashFlip();
    updateHud();
    playSound('flip');
  });
  objective = new SkyObjective(world.crystals.length);
  health = new Health();

  game.time = 0;
  updateHud();
}

// ---------------------------------------------------------------------------
// HUD

function rgbCss(id) {
  const [r, g, b] = colorOf(id);
  return `rgb(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)})`;
}

function buildHotbar() {
  hotbarEl.innerHTML = HOTBAR.map((id, index) => (
    `<div class="slot" data-index="${index}" title="${labelOf(id)}">` +
    `<span class="num">${index + 1}</span>` +
    `<span class="swatch" style="--c:${rgbCss(id)}"></span>` +
    `<span class="name">${labelOf(id)}</span>` +
    '</div>'
  )).join('');
  for (const slot of hotbarEl.querySelectorAll('.slot')) {
    slot.addEventListener('click', () => selectSlot(Number(slot.dataset.index)));
  }
  selectSlot(0);
}

function selectSlot(index) {
  if (index < 0 || index >= HOTBAR.length) return;
  game.selected = index;
  for (const slot of hotbarEl.querySelectorAll('.slot')) {
    slot.classList.toggle('active', Number(slot.dataset.index) === index);
  }
}

function updateHud() {
  crystalCountEl.textContent = `${objective.collected} / ${objective.total}`;
  goalEl.classList.toggle('full', objective.won);
  renderHearts();
  updateGravityHud();
}

function renderHearts() {
  const marks = [];
  for (let i = 0; i < health.max; i += 1) {
    marks.push(`<span class="heart ${i < health.hearts ? 'full' : 'empty'}">♥</span>`);
  }
  heartsEl.innerHTML = marks.join('');
}

function updateGravityHud() {
  const up = player.gravitySign > 0;
  gravityPill.classList.toggle('up', up);
  gravityPill.classList.toggle('down', !up);
  gravityArrow.textContent = up ? '▲' : '▼';
  gravityLabel.textContent = up ? 'Gravity up' : 'Gravity down';
}

function flashFlip() {
  flipFlash.classList.add('on');
  setTimeout(() => flipFlash.classList.remove('on'), 70);
}

function flashHurt() {
  hurtFlash.classList.add('on');
  setTimeout(() => hurtFlash.classList.remove('on'), 90);
}

// ---------------------------------------------------------------------------
// Input

const keys = new Set();
window.addEventListener('keydown', (event) => {
  keys.add(event.code);
  if (event.repeat) return;
  if (event.code === 'KeyR' && (game.mode === 'play' || game.mode === 'won' || game.mode === 'lost')) restartGame();
  if (event.code === 'KeyG' && game.mode === 'play') gravity.flip('key');
  if (event.code === 'Escape' && game.mode === 'play') document.exitPointerLock?.();
  if (event.code.startsWith('Digit') && game.mode === 'play') {
    const slot = Number(event.code.slice(5)) - 1;
    if (slot >= 0 && slot < HOTBAR.length) selectSlot(slot);
  }
});
window.addEventListener('keyup', (event) => keys.delete(event.code));

// requestPointerLock returns a promise in current browsers. A refused lock
// (an unfocused window, a page in an iframe) rejects asynchronously, so the
// rejection is swallowed here too: the game still takes keyboard input.
function requestPointerLock() {
  try {
    const pending = renderer.domElement.requestPointerLock?.();
    if (pending && typeof pending.catch === 'function') pending.catch(() => {});
  } catch {
    // A synchronous refusal means the same: play on without the mouse.
  }
}

renderer.domElement.addEventListener('click', () => {
  if (game.mode === 'play' && !game.pointerLocked && !game.freeLook) requestPointerLock();
});

document.addEventListener('pointerlockchange', () => {
  game.pointerLocked = document.pointerLockElement === renderer.domElement;
  if (game.mode !== 'play' || game.freeLook) return;
  if (game.pointerLocked) {
    title.classList.add('hidden');
  } else {
    title.classList.remove('hidden');
    playButton.textContent = 'Resume';
  }
});

document.addEventListener('mousemove', (event) => {
  if (!game.pointerLocked || game.mode !== 'play') return;
  player.yaw -= event.movementX * 0.0022;
  player.pitch -= event.movementY * 0.0022;
  player.pitch = Math.max(-1.45, Math.min(1.45, player.pitch));
});

renderer.domElement.addEventListener('mousedown', (event) => {
  if (game.mode !== 'play') return;
  if (!game.pointerLocked && !game.freeLook) return;
  event.preventDefault();
  if (event.button === 0) mine();
  else if (event.button === 2) place();
});

document.addEventListener('contextmenu', (event) => {
  if (game.mode === 'play') event.preventDefault();
});

function startPlay(freeLook = false) {
  game.mode = 'play';
  game.freeLook = freeLook;
  title.classList.add('hidden');
  winPanel.classList.add('hidden');
  losePanel.classList.add('hidden');
  hud.classList.add('visible');
  updateHud();
  if (!freeLook) requestPointerLock();
}

playButton.addEventListener('click', () => {
  playButton.textContent = 'Resume';
  startPlay(false);
});
againButton.addEventListener('click', restartGame);
retryButton.addEventListener('click', restartGame);

// ---------------------------------------------------------------------------
// Actions: digging, building, flipping, winning, restarting

const rayDirection = new THREE.Vector3();

function currentTarget() {
  camera.getWorldDirection(rayDirection);
  return raycastVoxel(world, camera.position, rayDirection, REACH);
}

function mine() {
  const hit = currentTarget();
  if (!hit) {
    playSound('deny');
    return false;
  }
  if (hit.id === BEACON || hit.id === FLIP) {
    playSound('deny');
    return false;
  }
  const gotCrystal = hit.id === CRYSTAL && objective.takeCrystal(world, hit.x, hit.y, hit.z);
  breakBlock(world, hit.x, hit.y, hit.z);
  refreshWorldMesh();
  if (gotCrystal) {
    playSound('crystal');
    updateHud();
    if (objective.won) winGame();
  } else {
    playSound('break');
  }
  return true;
}

function place() {
  const hit = currentTarget();
  if (!hit) {
    playSound('deny');
    return false;
  }
  const x = hit.x + hit.normal[0];
  const y = hit.y + hit.normal[1];
  const z = hit.z + hit.normal[2];
  const id = HOTBAR[game.selected];
  if (!placeBlock(world, player, x, y, z, id)) {
    playSound('deny');
    return false;
  }
  refreshWorldMesh();
  playSound('place');
  return true;
}

// Falling off the islands: back to the meadow, one heart lighter. With the
// last heart gone the run ends on the game over panel.
function damagePlayer(amount = 1) {
  if (game.mode !== 'play') return false;
  health.hurt(amount);
  updateHud();
  flashHurt();
  playSound('hurt');
  if (health.lost) loseGame();
  return true;
}

function fallIntoVoid() {
  respawnPlayer();
  damagePlayer(1);
}

function loseGame() {
  if (game.mode === 'lost') return;
  game.mode = 'lost';
  hud.classList.add('visible');
  losePanel.classList.remove('hidden');
  highlight.visible = false;
  updateHud();
  playSound('lose');
  document.exitPointerLock?.();
}

function winGame() {
  if (game.mode === 'won') return;
  game.mode = 'won';
  beaconBeam.visible = true;
  beaconLight.intensity = 2.6;
  hud.classList.add('visible');
  winPanel.classList.remove('hidden');
  highlight.visible = false;
  updateHud();
  playSound('win');
  document.exitPointerLock?.();
}

function respawnPlayer() {
  player.gravitySign = -1;
  player.reset(world.spawn);
  gravity.reset();
}

function restartGame() {
  createSession();
  winPanel.classList.add('hidden');
  losePanel.classList.add('hidden');
  startPlay(game.freeLook);
  camera.position.set(player.x, player.cameraY, player.z);
  camera.rotation.set(player.pitch, player.yaw, 0);
}

// ---------------------------------------------------------------------------
// Frame

const clock = new THREE.Clock();

function updatePlay(dt) {
  gravity.update(dt, world);

  const forward = keys.has('KeyW') ? 1 : 0;
  const back = keys.has('KeyS') ? 1 : 0;
  const left = keys.has('KeyA') ? 1 : 0;
  const right = keys.has('KeyD') ? 1 : 0;

  const sin = Math.sin(player.yaw);
  const cos = Math.cos(player.yaw);
  const forwardAmount = forward - back;
  const strafeAmount = right - left;
  let wishX = -sin * forwardAmount + cos * strafeAmount;
  let wishZ = -cos * forwardAmount - sin * strafeAmount;
  const length = Math.hypot(wishX, wishZ);
  if (length > 1) {
    wishX /= length;
    wishZ /= length;
  }

  if (player.step(dt, wishX, wishZ, keys.has('Space'))) playSound('jump');

  // Off either edge of the sky column: back to the meadow with the crystals
  // already gathered kept, minus a heart.
  if (player.y < -10 || player.y > world.sy + 10) fallIntoVoid();

  camera.position.set(player.x, player.cameraY, player.z);
  camera.rotation.y = player.yaw;
  camera.rotation.x = player.pitch;

  const hit = currentTarget();
  if (hit && hit.id !== BEACON && hit.id !== FLIP) {
    highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
    highlight.visible = true;
  } else {
    highlight.visible = false;
  }
}

function updateTitle(dt) {
  game.time += dt;
  const radius = 46;
  const angle = game.time * 0.12 + 0.7;
  const height = 33 + Math.sin(game.time * 0.25) * 2;
  camera.position.set(world.sx / 2 + Math.cos(angle) * radius, height, world.sz / 2 + Math.sin(angle) * radius);
  camera.lookAt(world.sx / 2, 30, world.sz / 2);
}

function animateBeacon() {
  if (!objective.won) return;
  const pulse = 0.5 + 0.5 * Math.sin(game.time * 2.4);
  beaconBeam.material.opacity = 0.22 + pulse * 0.3;
  beaconLight.intensity = 2.2 + pulse * 1.6;
}

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  game.time += dt;
  if (game.mode === 'play') updatePlay(dt);
  else if (game.mode === 'title') updateTitle(dt);
  animateBeacon();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------------------------------------------------------------------------
// Screenshot staging and console handle
//
// `?shot=start|play|win&seed=N` stages a readable scene and sets
// window.__shotReady after two rendered frames. `?start=play` still drops
// straight into the game with a free camera for poking around.

function stageScene() {
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot');

  if (!shot) {
    // `?start=play` drops straight into the game with a free camera.
    if (params.get('start') === 'play') {
      game.freeLook = true;
      startPlay(true);
      camera.position.set(player.x, player.cameraY, player.z);
      camera.rotation.set(player.pitch, player.yaw, 0);
      updateHud();
    } else {
      updateTitle(0);
    }
    return;
  }

  game.freeLook = true;
  if (shot === 'start') {
    updateTitle(0);
  } else {
    startPlay(true);
    player.pitch = 0.18;
    if (shot === 'play') {
      // A few steps off spawn, tilted up so the shot carries the twist:
      // the meadow underfoot and the upside-down island with its crystals
      // hanging overhead.
      player.x = world.spawn.x + 2;
      player.z = world.spawn.z + 2;
      player.y = world.surfaceAt(Math.floor(player.x), Math.floor(player.z)) + 1.02;
      player.yaw = Math.PI / 4 + 0.45;
      player.pitch = 0.5;
    }
    if (shot === 'over') {
      health.hearts = 0;
      health.lost = true;
      loseGame();
      player.x = world.spawn.x - 3;
      player.z = world.spawn.z + 3;
      player.yaw = -Math.PI / 2;
      player.pitch = 0.24;
    }
    if (shot === 'win') {
      for (const crystal of world.crystals) {
        if (crystal.taken) continue;
        world.set(crystal.x, crystal.y, crystal.z, 0);
        crystal.taken = true;
      }
      objective.collected = objective.total;
      objective.won = true;
      refreshWorldMesh();
      player.x = world.beacon.x + 6.5;
      player.z = world.beacon.z + 6.5;
      player.y = world.surfaceAt(Math.floor(player.x), Math.floor(player.z)) + 1.02;
      player.yaw = Math.PI / 4;
      player.pitch = 0.12;
      winGame();
    }
    camera.position.set(player.x, player.cameraY, player.z);
    camera.rotation.set(player.pitch, player.yaw, 0);
  }
  updateHud();

  requestAnimationFrame(() => requestAnimationFrame(() => {
    window.__shotReady = true;
  }));
}

createSession();
buildHotbar();
stageScene();
frame();

// Handy for poking at the world from the console while building it, and for
// the headless screenshot run.
window.tumblesky = {
  get world() { return world; },
  get player() { return player; },
  get gravity() { return gravity; },
  get objective() { return objective; },
  get health() { return health; },
  camera,
  scene,
  state: game,
  actions: {
    mine,
    place,
    warp(x, z, yaw = 0, pitch = 0) {
      player.x = x;
      player.z = z;
      player.y = world.surfaceAt(Math.floor(x), Math.floor(z)) + 1.02;
      player.yaw = yaw;
      player.pitch = pitch;
      player.gravitySign = -1;
      camera.position.set(player.x, player.cameraY, player.z);
      camera.rotation.set(player.pitch, player.yaw, 0);
    },
    flip() { return gravity.flip('debug'); },
    damage: damagePlayer,
    restart: restartGame,
    target: currentTarget,
    select: selectSlot,
  },
};

// Tumblesky's boot and loop: build the renderer, the two-island world, the
// player and the camera, then run the title screen until Play is pressed and
// the game proper after that. Mining, the gravity flip and the crystal hunt
// hang off this loop in their own files.

import { World } from './world.js';
import { Player } from './player.js';
import { buildWorldMeshes, buildSky } from './render.js';

const SEED = 7;

const stage = document.getElementById('stage');
const title = document.getElementById('title');
const playButton = document.getElementById('play');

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

const world = new World(SEED);
const islands = buildWorldMeshes(world);
scene.add(islands.group);

const player = new Player(world);
// Face the shaft of the shrine from the spawn point.
player.yaw = Math.PI / 4;

const state = {
  mode: 'title', // title | play
  time: 0,
  pointerLocked: false,
};

// ---------------------------------------------------------------------------
// Input

const keys = new Set();
window.addEventListener('keydown', (event) => {
  keys.add(event.code);
  if (event.code === 'KeyR' && state.mode === 'play') respawn();
  if (event.code === 'Escape' && state.mode === 'play') document.exitPointerLock?.();
});
window.addEventListener('keyup', (event) => keys.delete(event.code));

renderer.domElement.addEventListener('click', () => {
  if (state.mode === 'play' && !state.pointerLocked) renderer.domElement.requestPointerLock();
});

document.addEventListener('pointerlockchange', () => {
  state.pointerLocked = document.pointerLockElement === renderer.domElement;
  if (state.mode !== 'play') return;
  if (state.pointerLocked) title.classList.add('hidden');
  else {
    title.classList.remove('hidden');
    playButton.textContent = 'Resume';
  }
});

document.addEventListener('mousemove', (event) => {
  if (!state.pointerLocked) return;
  player.yaw -= event.movementX * 0.0022;
  player.pitch -= event.movementY * 0.0022;
  player.pitch = Math.max(-1.45, Math.min(1.45, player.pitch));
});

function startGame() {
  state.mode = 'play';
  title.classList.add('hidden');
  renderer.domElement.requestPointerLock?.();
}

playButton.addEventListener('click', startGame);

// ---------------------------------------------------------------------------
// Frame

const clock = new THREE.Clock();

function respawn() {
  player.reset(world.spawn);
}

function updatePlay(dt) {
  const forward = keys.has('KeyW') ? 1 : 0;
  const back = keys.has('KeyS') ? 1 : 0;
  const left = keys.has('KeyA') ? 1 : 0;
  const right = keys.has('KeyD') ? 1 : 0;

  let wishX = 0;
  let wishZ = 0;
  const sin = Math.sin(player.yaw);
  const cos = Math.cos(player.yaw);
  const forwardAmount = forward - back;
  const strafeAmount = right - left;
  wishX = -sin * forwardAmount + cos * strafeAmount;
  wishZ = -cos * forwardAmount - sin * strafeAmount;
  const length = Math.hypot(wishX, wishZ);
  if (length > 1) {
    wishX /= length;
    wishZ /= length;
  }

  player.step(dt, wishX, wishZ, keys.has('Space'));

  // Falling out of the world: back to spawn for now; lost hearts come with
  // the void rules.
  if (player.y < -8) respawn();

  camera.position.set(player.x, player.cameraY, player.z);
  camera.rotation.y = player.yaw;
  camera.rotation.x = player.pitch;
}

function updateTitle(dt) {
  state.time += dt;
  const radius = 46;
  const angle = state.time * 0.12 + 0.7;
  const height = 33 + Math.sin(state.time * 0.25) * 2;
  camera.position.set(world.sx / 2 + Math.cos(angle) * radius, height, world.sz / 2 + Math.sin(angle) * radius);
  camera.lookAt(world.sx / 2, 30, world.sz / 2);
}

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (state.mode === 'play') updatePlay(dt);
  else updateTitle(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Handy for poking at the world from the console while building it.
window.tumblesky = { world, player, camera, scene, state };

// `?start=play` drops straight into the game without pointer lock, so the
// world can be looked at (and screenshotted) without a click.
const params = new URLSearchParams(location.search);
if (params.get('start') === 'play') {
  state.mode = 'play';
  title.classList.add('hidden');
  camera.position.set(player.x, player.cameraY, player.z);
  camera.rotation.set(0, 0, 0);
  const spin = Number(params.get('yaw'));
  const tilt = Number(params.get('pitch'));
  player.yaw = Number.isFinite(spin) ? spin : Math.PI / 4;
  player.pitch = Number.isFinite(tilt) ? tilt : -0.05;
  camera.rotation.y = player.yaw;
  camera.rotation.x = player.pitch;
} else {
  updateTitle(0);
}
frame();

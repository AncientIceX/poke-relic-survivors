// node tools/check-world.cjs [path/to/vs-game.js] — trusted local scripts only.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Share the browser, deterministic RNG and storage, not check-game's battle simulation.
const fixture = path.join(__dirname, 'check-game.cjs');
const source = fs.readFileSync(fixture, 'utf8');
const end = source.indexOf('// Drive the real functions directly:');
assert(end > 0, 'check-game.cjs VM setup marker changed');
const setup = vm.compileFunction(source.slice(0, end) + `
  return { context, listeners, byId, advance(ms) { now += ms; } };
`, ['require', '__dirname', 'process'], { filename: fixture });
const { context, listeners, byId, advance } = setup(require, __dirname, process);
const { size, startRun, updateRun, current, companion, explored, reload } = vm.runInContext(`({
  size: WORLD_SIZE, startRun, updateRun, current: () => RUN,
  companion: () => createCompanion(Number(Object.keys(STARTER_LEARNSETS).find(k => Number(k) !== RUN.baseId))),
  explored: () => SAVE.explored, reload: () => loadSave().explored
})`, context);
assert.equal(size, 126000);
const cell = size / 3;
const zones = Array.from({ length: 9 }, (_, i) => i);
const dt = 1 / 30;
function flags(actual, expected, label) {
  assert(Array.isArray(actual), label);
  assert.deepEqual([...actual], zones.map(i => expected.has(i)), label);
}
function checkExplored(data, expected) {
  assert(data && typeof data === 'object', 'Missing SAVE.explored');
  for (const i of expected) assert(data[i], `Missing permanent discovery: ${i}`);
}
function checkClock(r) {
  assert(Number.isFinite(r.clock) && r.clock >= 0 && r.clock <= 720, `clock=${r.clock}`);
  assert.equal(typeof r.phase, 'string');
  assert(/\p{Script=Han}/u.test(r.phase), `phase=${r.phase}`);
}
// Accept either a centered world or a top-left origin; all samples must agree.
let origins = [0, -size / 2];
function zoneAt(x, y, min) {
  const index = v => Math.min(2, Math.floor((v - min) / cell));
  if (![x, y].every(v => Number.isFinite(v) && v >= min && v <= min + size)) return -1;
  return index(y) * 3 + index(x);
}
const discovered = new Set(), positions = new Set(), seeds = new Set();
function start() {
  startRun();
  const r = current();
  assert(zones.includes(r.zone) && Number.isInteger(r.seed));
  origins = origins.filter(min => zoneAt(r.x, r.y, min) === r.zone);
  assert(origins.length, `Invalid spawn ${r.x},${r.y} in zone ${r.zone}`);
  positions.add(`${r.x},${r.y}`);
  seeds.add(r.seed);
  checkClock(r);
  flags(r.visited, new Set([r.zone]), 'initial visited');
  flags(r.centers, new Set(), 'initial centers');
  discovered.add(r.zone);
  checkExplored(explored(), discovered);
  return r;
}
let r;
for (let i = 0; i < 16; i++) r = start();
assert(positions.size > 1 && seeds.size > 1 && discovered.size > 1, 'Spawns, seeds or zones never vary');
assert.equal(origins.length, 1);
const min = origins[0], max = min + size;
const visited = new Set([r.zone]), used = new Set();
const seed = r.seed;
const ally = companion();
r.companions.push(ally);
const team = () => [r.baseId, r.level, ...r.moves.map(m => m.id),
  ...r.companions.map(c => [c.baseId, c.level, c.moveId])];
const original = team();
function tick() {
  advance(dt * 1000);
  updateRun(dt);
  assert(current() === r && !r.over && !r.paused, 'Run interrupted');
  assert.equal(r.seed, seed);
  assert.deepEqual(team(), original, 'Team changed across zones');
  assert(r.companions.includes(ally), 'Companion replaced');
  const zone = zoneAt(r.x, r.y, min);
  assert(zones.includes(zone), `Outside world: ${r.x},${r.y}`);
  assert.equal(r.zone, zone);
  visited.add(zone);
  discovered.add(zone);
  flags(r.visited, visited, 'visited');
  checkExplored(explored(), discovered);
  checkClock(r);
}
function place(x, y) {
  r.x = ally.x = x;
  r.y = ally.y = y;
  tick();
}
function move(code) {
  listeners.get('keydown')({ code });
  try { tick(); } finally { listeners.get('keyup')({ code }); }
}
const clock = r.clock;
place(min + cell - 1, min + 1000);
assert.equal(r.zone, 0);
move('KeyD');
assert.equal(r.zone, 1);
place(min + cell + 1000, min + cell - 1);
move('KeyS');
assert.equal(r.zone, 4);
assert.notEqual(r.clock, clock, 'Active clock stalled');

byId('btn-pause').click();
assert(r.paused);
const snapshot = () => JSON.stringify([r.time, r.clock, r.phase, r.seed, r.x, r.y, r.zone,
  r.hp, r.visited, r.centers, explored(), team(), ally.x, ally.y]);
const frozen = snapshot();
listeners.get('keydown')({ code: 'KeyD' });
for (let i = 0; i < 30; i++) { advance(dt * 1000); updateRun(dt); }
listeners.get('keyup')({ code: 'KeyD' });
assert.equal(snapshot(), frozen, 'World advanced during pause');
byId('modal-box').querySelector('#btn-resume').click();
assert(!r.paused);

for (const [x, y, code, zone] of [[min + 1, min + 1000, 'KeyA', 0],
  [max - 1, min + 1000, 'KeyD', 2], [min + 1000, min + 1, 'KeyW', 0],
  [min + 1000, max - 1, 'KeyS', 6]]) {
  place(x, y);
  move(code);
  assert.equal(r.zone, zone, `Wrapped at ${code}`);
}
const hurt = Math.floor(r.maxHp / 2);
for (const i of zones) {
  const x = min + (i % 3 + 0.5) * cell;
  const y = min + (Math.floor(i / 3) + 0.5) * cell;
  r.hp = hurt;
  place(x + 43, y);
  assert.equal(r.zone, i);
  assert.equal(r.hp, hurt, `Healed outside center ${i}`);
  flags(r.centers, used, 'outside radius');
  place(x + 41, y);
  assert(r.hp > hurt && r.hp <= r.maxHp, `Center ${i} did not heal correctly`);
  used.add(i);
  flags(r.centers, used, 'center consumed');
  r.hp = hurt;
  place(x, y);
  assert.equal(r.hp, hurt, `Repeated heal while staying at ${i}`);
  place(x + 60, y);
  place(x, y);
  assert.equal(r.hp, hurt, `Repeated heal on re-entry at ${i}`);
}
assert.equal(visited.size, 9);
r.hp = hurt;
place(min + cell / 2, min + cell / 2);
assert.equal(r.hp, hurt, 'Center reset after leaving zone');
flags(r.centers, used, 'all centers consumed');
checkExplored(reload(), discovered);
start(); // Run-specific flags reset, permanent geography survives.
console.log(`World OK: ${positions.size} spawn positions, ${seeds.size} seeds, 9 zones and centers`);

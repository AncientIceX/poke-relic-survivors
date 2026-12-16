// node tools/check-travel.cjs [path/to/vs-game.js] — trusted local scripts only.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Reuse check-world's seeded browser VM without starting its simulation.
const fixture = path.join(__dirname, 'check-world.cjs');
const source = fs.readFileSync(fixture, 'utf8');
const end = source.indexOf('const { size, startRun,');
assert(end > 0, 'check-world.cjs VM setup marker changed');
const setup = vm.compileFunction(source.slice(0, end) + '\nreturn context;',
  ['require', '__dirname', 'process'], { filename: fixture });
const context = setup(require, __dirname, process);
const { size, riverX, terrainAt, travelStep, worldBirth } = vm.runInContext(
  '({ size: WORLD_SIZE, riverX, terrainAt, travelStep, worldBirth })', context);

const min = 16, max = size - 16; // worldClip's map margin
function inBounds({ x, y }, label) {
  assert([x, y].every(v => Number.isFinite(v) && min <= v && v <= max),
    `${label}: outside world at ${x},${y}`);
}
function step(x, y, dx, dy, canCross, label) {
  const unit = { x, y };
  travelStep(unit, dx, dy, canCross);
  inBounds(unit, label);
  if (!canCross) assert.notEqual(terrainAt(unit.x, unit.y), 'deep', label);
  return unit;
}
function near(actual, expected, label) {
  assert(Math.abs(actual - expected) < 1e-6, `${label}: expected ${expected}, got ${actual}`);
}

for (const n of [0, 1, Math.floor(size / 2400), Math.floor(size / 1200) - 1]) {
  const bridgeY = 600 + 1200 * n;
  const centers = new Set();
  for (let i = 0; i < 9; i++) {
    centers.add(riverX(i, bridgeY));
    for (const offset of [-300, -53, -51, 0, 51, 53, 300]) {
      const y = bridgeY + offset, x = riverX(i, y);
      const bridge = Math.abs(offset) < 52;
      const label = `river ${i}, y=${y}`;
      inBounds({ x, y }, label);
      assert.equal(terrainAt(x, y), bridge ? 'bridge' : 'deep', label);
      for (const side of [-1, 1]) {
        const bank = `${label}, side=${side}`;
        assert.equal(terrainAt(x + side * 64, y), bridge ? 'bridge' : 'deep', bank);
        assert(!['deep', 'bridge'].includes(terrainAt(x + side * 66, y)), bank);
        if (offset !== 0 && Math.abs(offset) !== 300) continue;

        // Both endpoints are dry: checking only the destination would tunnel through.
        const start = x + side * 100;
        assert.notEqual(terrainAt(start, y), 'deep', bank);
        for (const canCross of [false, true]) {
          const unit = step(start, y, -side * 200, 0, canCross, bank);
          near(unit.y, y, bank);
          if (bridge || canCross) near(unit.x, x - side * 100, bank);
          else assert(side * (unit.x - x) >= 65 - 1e-6, `Tunneled: ${bank}`);
        }
        if (!bridge) {
          const walker = step(start, y, -side * 100, 0, false, bank);
          assert(side * (walker.x - x) >= 65 - 1e-6, bank);
          const swimmer = step(start, y, -side * 100, 0, true, bank);
          near(swimmer.x, x, bank);
          near(swimmer.y, y, bank);
        }
      }
    }
  }
  assert.equal(centers.size, 9, `Duplicate river centers at y=${bridgeY}`);
}

for (let i = 0; i < 1000; i++) {
  const birth = worldBirth();
  inBounds(birth, `birth ${i}`);
  assert.notEqual(terrainAt(birth.x, birth.y), 'deep', `birth ${i}: ${birth.x},${birth.y}`);
}

for (const canCross of [false, true]) {
  for (const edge of [min, max]) {
    const sign = edge === min ? -1 : 1;
    for (const axis of ['x', 'y']) {
      const label = `${axis} edge ${edge}, canCross=${canCross}`;
      const start = edge - sign * 32, delta = sign * 128;
      const unit = axis === 'x' ? step(start, 600, delta, 0, canCross, label)
        : step(600, start, 0, delta, canCross, label);
      near(unit[axis], edge, label);
      near(unit[axis === 'x' ? 'y' : 'x'], 600, label);
    }
  }
}
console.log('Travel OK: 9 rivers, bridges, deep water, tunneling, 1000 births and world edges');

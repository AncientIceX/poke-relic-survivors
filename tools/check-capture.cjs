// node tools/check-capture.cjs [path/to/vs-game.js] — trusted local scripts only.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Reuse check-world's setup without running its exploration assertions.
const fixture = path.join(__dirname, 'check-world.cjs');
const source = fs.readFileSync(fixture, 'utf8');
const end = source.indexOf('const { context, listeners, byId, advance } = setup(');
assert(end > 0, 'check-world.cjs VM setup marker changed');
const setup = vm.compileFunction(source.slice(0, end) + '\nreturn setup;',
  ['require', '__dirname', 'process'], { filename: fixture })(require, __dirname, process);
const { context } = setup(require, __dirname, process);
const { run, wilds, spawnCompanionBall, captureChance, attemptCapture, gainCompanionXp,
  computePokemonStats, moves } = vm.runInContext(`
  startRun();
  ({ run: RUN, spawnCompanionBall, captureChance, attemptCapture, gainCompanionXp,
     computePokemonStats, moves: MOVES_DB,
     wilds: [...new Set(Object.values(GEN_WILDS).flat())].filter(id =>
       id !== RUN.baseId && id !== RUN.speciesId && !STARTER_LEARNSETS[id] && !ownsFamily(id))
       .filter((id,i,ids)=>ids.findIndex(j=>ALLY_DATA[j].family===ALLY_DATA[id].family)===i) })
`, context);
assert.equal(run.companions.length, 0);
assert(wilds.length >= 6, 'Need six distinct non-starter wild species');

function drop(species) {
  const before = run.fieldBalls.length;
  spawnCompanionBall(false, run.x, run.y, { species, level: 5, isBoss: false, isElite: false });
  assert.equal(run.fieldBalls.length, before + 1, `Missing ball for ${species}`);
  const ball = run.fieldBalls.pop();
  assert.equal(ball.species, species, 'Ball lost the defeated species');
  const chance = captureChance(ball);
  assert(Number.isFinite(chance) && chance >= 0 && chance <= 1, `Invalid chance: ${chance}`);
  return ball;
}

function checkUnit(unit, species) {
  assert.equal(unit.speciesId, species);
  assert(Number.isInteger(unit.level) && unit.level > 0);
  assert(Number.isFinite(unit.stats.maxHp) && unit.stats.maxHp > 0);
  assert.equal(unit.stats.maxHp, computePokemonStats(species, unit.level, false, false).maxHp);
  assert(Object.hasOwn(moves, unit.moveId) && moves[unit.moveId].n, `Invalid move: ${unit.moveId}`);
  assert(Number.isFinite(unit.xpNeed) && unit.xpNeed > 0);
}

function recruit(species) {
  const slot = run.companions.length;
  attemptCapture(drop(species), 0);
  assert.equal(run.companions.length, slot + 1, `Failed to capture ${species}`);
  const unit = run.companions[slot];
  checkUnit(unit, species);
  return unit;
}

function unchanged(ball, roll, label) {
  const team = Array.from(run.companions, unit => ({ unit, species: unit.speciesId }));
  attemptCapture(ball, roll);
  assert.equal(run.companions.length, team.length, label);
  team.forEach(({ unit, species }, i) => {
    assert.equal(run.companions[i], unit, `${label}: replaced slot ${i}`);
    assert.equal(unit.speciesId, species, `${label}: changed species in slot ${i}`);
  });
}

unchanged(drop(wilds[0]), 1, 'Failed roll');
// A pending drop can become a duplicate or encounter a full team before pickup.
const duplicate = drop(wilds[0]);
const first = recruit(wilds[0]);
unchanged(duplicate, 0, 'Duplicate');
const { level, xp, xpNeed } = first;
assert(Number.isFinite(xp) && xp >= 0 && xp < xpNeed);
gainCompanionXp(first, xpNeed - xp);
assert.equal(first.level, level + 1);
assert.equal(first.xp, 0);
checkUnit(first, wilds[0]);

for (let i = 1; i < 4; i++) recruit(wilds[i]);
const overflow = drop(wilds[5]);
recruit(wilds[4]);
assert.equal(run.companions.length, 5);
unchanged(overflow, 0, 'Full team');
vm.runInContext(`{
  const c=RUN.companions[0];
  hurtAlly(c,99999);if(c.hp)throw Error('fatal');
  RUN.fieldItems.push({x:RUN.x,y:RUN.y,cat:'revival',def:{full:false}});
  updateRun(1/60);if(c.hp!==Math.round(c.maxHp/2))throw Error('pickup');
  c.invulnT=0;hurtAlly(c,99999);pickupFieldItem({cat:'revival',def:{full:true}});
  if(c.hp!==c.maxHp)throw Error('full restore');
  const next=ALLY_DATA[c.speciesId].evolution;
  if(next){while(c.level<next[1])gainCompanionXp(c,c.xpNeed);if(c.speciesId!==next[0])throw Error('evolution');}
  for(let i=0;i<180;i++)updateRun(1/60);
  if(!RUN.companions.every(v=>Number.isFinite(v.x+v.y+v.hp+v.timer)))throw Error('invalid party');
}`,context);
console.log('Capture, revival and party checks passed:', Array.from(run.companions, c => c.speciesId));

// node tools/check-team.cjs [path/to/vs-game.js] — trusted local scripts only.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Reuse check-world's VM and clock without driving its world tests.
const fixture = path.join(__dirname, 'check-world.cjs');
const source = fs.readFileSync(fixture, 'utf8');
const end = source.indexOf('const { size, startRun,');
assert(end > 0, 'check-world.cjs VM setup marker changed');
const setup = vm.compileFunction(source.slice(0, end) + '\nreturn { context, advance };',
  ['require', '__dirname', 'process'], { filename: fixture });
const { context, advance } = setup(require, __dirname, process);
const { ids, start, createCompanion, canTraverse, teamTravel, hurtAlly, reviveAlly,
  gainCompanionXp, getActiveSynergyCounts, updateRun, cell } = vm.runInContext(`({
  ids: Object.keys(STARTER_LEARNSETS).map(Number),
  start(id) { SAVE.selectedChar = id; startRun(); return RUN; },
  createCompanion, canTraverse, teamTravel, hurtAlly, reviveAlly,
  gainCompanionXp, getActiveSynergyCounts, updateRun, cell: REGION_SIZE
})`, context);

const lead = ids.find(id => !canTraverse(id));
assert(lead, 'Need a starter without terrain traversal');
const r = start(lead);
assert.equal(teamTravel(), false);
const counts = () => ({ ...getActiveSynergyCounts() });
const solo = counts();
function checkFriendship(c) {
  assert(Number.isFinite(c.friendship) && c.friendship >= 0 && c.friendship <= 255,
    `Invalid friendship for ${c.baseId}: ${c.friendship}`);
}
function recruit(id) {
  const c = createCompanion(id);
  assert.equal(c.baseId, id);
  assert(Number.isFinite(c.maxHp) && c.maxHp > 0);
  assert.equal(c.hp, c.maxHp);
  assert(Number.isFinite(c.invulnT) && c.invulnT >= 0);
  checkFriendship(c);
  r.companions.push(c);
  return c;
}
function faint(c) {
  c.invulnT = 0; // Clear any spawn or revival protection before testing lethal damage.
  hurtAlly(c, c.maxHp * 10);
  assert.equal(c.hp, 0);
  assert(r.companions.includes(c), 'Fainted ally removed from team');
  checkFriendship(c);
}

const traveler = ids.find(id => canTraverse(id));
assert(traveler, 'Need a starter with terrain traversal');
const ally = recruit(traveler);
const together = counts();
assert.notDeepEqual(together, solo, 'Living ally must contribute to synergy');
assert.equal(teamTravel(), true);
faint(ally);
const before = [ally.level, ally.xp];
gainCompanionXp(ally, ally.xpNeed + 1);
assert.deepEqual([ally.level, ally.xp], before, 'Fainted ally gained XP');
assert.deepEqual(counts(), solo, 'Fainted ally still contributes to synergy');
assert.equal(teamTravel(), true, 'Fainting disabled terrain traversal');
reviveAlly(ally);
assert(ally.hp > 0 && Math.abs(ally.hp - ally.maxHp / 2) <= 0.5, 'Expected half HP on revival');
assert.deepEqual(counts(), together, 'Revival did not restore synergy');
checkFriendship(ally);

const other = ids.find(id => id !== lead && id !== traveler);
assert(other, 'Need a second distinct ally');
const second = recruit(other);
faint(ally);
faint(second);
const zone = r.zone;
assert.equal(r.centers[zone], false);
r.hp = r.maxHp;
r.x = (zone % 3 + 0.5) * cell;
r.y = (Math.floor(zone / 3) + 0.5) * cell;
const dt = 1 / 30;
advance(dt * 1000);
updateRun(dt);
assert.equal(r.hp, r.maxHp);
assert.equal(r.centers[zone], true, 'Center ignored fainted allies at full player HP');
for (const c of [ally, second]) {
  assert(r.companions.includes(c) && c.hp > 0 && c.hp <= c.maxHp,
    `Center did not revive ally ${c.baseId}`);
  checkFriendship(c);
}
console.log('Team OK: fainting, XP, synergy, traversal, revival and healing center');

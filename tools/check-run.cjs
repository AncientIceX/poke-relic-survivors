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
vm.runInContext(`{
 const ok=(v,t)=>{if(!v)throw Error(t)};
 startRun();const b=document.getElementById('modal-box');
 RUN.bossAcc=.01;updateRun(.03);ok(RUN.activeBoss&&RUN.bossRound===1,'spawn');
 const first=RUN.activeBoss;RUN.time=180;updateRun(.03);ok(RUN.enemies.filter(e=>e.isBoss).length===1,'unique');
 first.x=RUN.x+2100;updateRun(.03);ok(!RUN.activeBoss&&!RUN.bossesKilledThisRun&&RUN.breather>0,'disengage');
 const enemy={hp:10};recordHit(enemy,999,'direct');ok(RUN.report.direct===10,'overkill');
 RUN.invulnT=0;RUN.hp=2;RUN.heldItems.focus_sash=2;
 const shot=()=>RUN.enemyBullets.push({x:RUN.x,y:RUN.y,vx:0,vy:0,r:4,dmg:99999,life:1,source:first.species});
 shot();shot();updateRun(.02);ok(RUN.heldItems.focus_sash===1&&RUN.report.saves===1,'atomic save');
 suspendBattle();const t=RUN.time;updateRun(1);ok(t===RUN.time&&RUN.paused,'freeze');b.querySelector('#btn-resume').click();
 RUN.invulnT=0;RUN.heldItems.focus_sash=0;shot();updateRun(.02);ok(RUN.over&&loadSave().lastRun.cause.includes('远程'),'death');
 b.querySelector('#retry-run').click();ok(RUN.time===0&&!RUN.over&&!RUN.report.saves,'retry');
 endRun(false);ok(loadSave().lastRun.cause==='主动结算','quit');b.querySelector('#btn-back-menu').click();ok(!RUN,'menu');
}`,context);console.log('PASS boss / damage / freeze / retry / menu');

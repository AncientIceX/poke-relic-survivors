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
const { context, listeners, byId, advance } = setup(require, __dirname, process);vm.runInContext(`{
 const ok=(v,s)=>{if(!v)throw Error(s)};
 for(const id of [25,387,-1]){localStorage.setItem(SAVE_KEY,JSON.stringify({selectedChar:id}));SAVE=loadSave();ok(SAVE.selectedChar===1,'bad save');renderMenu()}
 SAVE.forceUnlockAll=true;
 for(const ch of CHARACTERS){SAVE.selectedChar=ch.id;startRun();ok(getStartingMoves(ch.id).join()===RUN.moves.map(m=>m.id).join(),'preview')}
 SAVE.selectedChar=158;startRun();RUN.level=15;RUN.xp=RUN.xpNeed;triggerPlayerLevelUp();const unlock=CHARACTERS.find(c=>c.id===387);ok(!unlock.check(SAVE),'early evolution');
 RUN.level=17;RUN.xp=RUN.xpNeed;triggerPlayerLevelUp();ok(unlock.check(loadSave()),'evolution');
 SAVE.selectedChar=1;startRun();const touch=id=>canvas.ontouchstart({preventDefault(){},changedTouches:[{identifier:id,clientX:110,clientY:110}]});touch(1);touch(2);ok(JOY.id===1,'joystick');resetJoystick();
 RUN.paused=true;RUN.awakening={};RUN.ultCharge=100;activateUltimateAwakening();ok(!RUN.ultActive&&RUN.ultCharge===100,'pause');
 startRun();RUN.time=370;RUN.waveEventIdx=1;checkClimaxWaveEvents();let n=RUN.enemies.length;checkClimaxWaveEvents();ok(n===RUN.enemies.length,'backlog');
 startRun();spawnEnemy(true);const boss=RUN.activeBoss;ok(!BOSS_AFFIXES.includes(boss.affix),'shared affix');RUN.fieldItems=Array.from({length:6},()=>({cat:'vitamin',def:{}}));killEnemy(boss);ok(RUN.fieldItems.some(x=>x.def.id==='treasure_chest'),'missing chest');
 startRun();RUN.gems=Array.from({length:141},()=>({kind:'berry',heal:2}));Math.random=()=>.6;spawnEnemy();killEnemy(RUN.enemies[0]);ok(!RUN.gems[0].xp&&RUN.gems.some(g=>g.kind==='xp'&&g.xp>0),'lost xp');
 for(const kills of [23,24]){startRun();clearSpatialGrid();RUN.kills=kills;RUN.hexes={goliath:1,sv_fire_ember:1};spawnEnemy();spawnEnemy();const [a,b]=RUN.enemies;Object.assign(a,{hp:0,burnT:1});Object.assign(b,{x:a.x,y:a.y,hp:1});insertEnemyToGrid(b);killEnemy(a);ok(RUN.kills===kills+2&&RUN.goliathStacks===1,'chain');}
 for(const sash of [0,1]){startRun();RUN.kills=24;RUN.hp=1;RUN.invulnT=0;RUN.heldItems.focus_sash=sash;RUN.heldItems.rocky_helmet=1;RUN.hexes={goliath:1};RUN.moves[0].timer=5;spawnEnemy();Object.assign(RUN.enemies[0],{x:RUN.x,y:RUN.y,hp:1});updateRun(.016);ok(sash?RUN.report.saves===1&&!RUN.over:RUN.over&&RUN.kills===24,'lethal contact')}
}`,context);console.log('PASS saves, previews, evolution, touch, pause, waves, chest, XP, lethal contact');

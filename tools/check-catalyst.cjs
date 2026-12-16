// node tools/check-catalyst.cjs [path/to/vs-game.js] — trusted local scripts only.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Reuse check-world's browser, deterministic RNG and storage setup.
const fixture = path.join(__dirname, 'check-world.cjs');
const source = fs.readFileSync(fixture, 'utf8');
const end = source.indexOf('const { size, startRun,');
assert(end > 0, 'check-world.cjs VM setup marker changed');
const setup = vm.compileFunction(source.slice(0, end) + `
return { context };`, ['require', '__dirname', 'process'], { filename: fixture });
const { context } = setup(require, __dirname, process);
vm.runInContext(`{
 startRun();const check=(v,msg)=>{if(!v)throw Error(msg)};
 const slot=RUN.moves[0],m=moveMastery(slot),key=WEAPON_EVO_RECIPES[MOVES_DB[slot.id].pat].cats[0];
 const box=document.getElementById('modal-box');
 const chest=()=>{pickupFieldItem({cat:'tactical',def:{id:'treasure_chest'}});box.querySelector('#btn-chest-ok').click()};
 RUN.heldItems[key]=2;Object.assign(m,{level:7,xp:959,hitTime:2});chest();check(!slot.evolvedSuper,'early unlock');
 tickMoveMastery(1);check(m.level===8,'mastery threshold');RUN.heldItems[key]=1;chest();check(!slot.evolvedSuper,'low item');
 RUN.heldItems.magnet_core=5;check(canMoveCatalystEvolve(slot),'universal item');RUN.heldItems.magnet_core=0;
 RUN.heldItems[key]=2;chest();check(slot.evolvedSuper&&!canMoveCatalystEvolve(slot),'unlock once');
 openBuildInspectorModal('relics');check(!/海克斯|基因改造遗物/.test(box.innerHTML)&&box.innerHTML.includes('队伍与羁绊'),'legacy UI');box.querySelector('#btn-resume').click();check(!RUN.paused,'resume');
 const ids=Object.keys(MOVES_DB).map(Number).filter(id=>canLearnNow(id)&&id!==165);
 const learn=id=>{offerPlayerMove(id);box.querySelector('[data-replace]').click()};
 while(RUN.moves.length<getMaxMoveSlots())learn(ids.shift());
 slot.timer=3;const fresh=ids.shift();learn(fresh);check(RUN.moveMemory[slot.id]===slot,'store');
 check(moveMastery(RUN.moves[0]).xp===480,'half carry');
 const recall=()=>{pauseRun();box.querySelector('[data-recall]').click()};
 recall();box.querySelector('#btn-skip-move').click();check(RUN.moves[0].id===fresh,'cancel');
 recall();box.querySelector('[data-replace]').click();check(RUN.moves[0]===slot&&slot.timer===3&&moveMastery(slot).xp===960&&!RUN.moveMemory[slot.id],'restore');
}`,context);console.log('PASS mastery 7->8, item thresholds, chest, team panel');

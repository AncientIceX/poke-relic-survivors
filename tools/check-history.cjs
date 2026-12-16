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
 const ok=(x,m)=>{if(!x)throw Error(m)};
 const box=document.getElementById('modal-box'),open=()=>document.getElementById('btn-history').click();
 open();ok(box.innerHTML.includes('完成一局'),'empty');box.querySelector('#history-close').click();
 localStorage.setItem(SAVE_KEY,JSON.stringify({maxLevel:18,totalKills:52,evs:{hp:4},explored:1,lastRun:{time:53,kills:4,cause:'<x>'}}));SAVE=loadSave();renderMenu();open();ok(box.innerHTML.includes('&lt;x&gt;')&&SAVE.evs.hp===4,'legacy');box.querySelector('#history-close').click();
 for(let i=0;i<22;i++){startRun();RUN.kills=i;RUN.time=80+i;endRun(false);endRun(false);box.querySelector('#btn-back-menu').click()}
 localStorage.setItem(SAVE_KEY,'{');SAVE=loadSave();ok(SAVE.history.length===20&&SAVE.history[0].kills===21&&SAVE.history[19].kills===2,'backup');open();ok(box.innerHTML.includes('最近 20 局'),'records');
 const set=localStorage.setItem;localStorage.setItem=()=>{throw Error('quota')};ok(!writeSave()&&saveNotice.includes('保存失败'),'notice');localStorage.setItem=set;ok(writeSave()&&!saveNotice,'retry');
 startRun();SAVE.totalKills+=77;suspendBattle();ok(loadSave().totalKills===SAVE.totalKills,'background');
}`,context);console.log('PASS history, old save, cap, recovery, quota, background');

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
 const ok=(v,m)=>{if(!v)throw Error(m)};
 const box=document.getElementById('modal-box');
 ok(!handleGameBack(),'main menu');document.getElementById('btn-history').click();ok(handleGameBack()&&!handleGameBack(),'menu modal');
 startRun();handleGameBack();ok(RUN.paused,'pause');handleGameBack();ok(!RUN.paused,'resume');
 const id=STARTER_LEARNSETS[RUN.baseId].tmMoves.find(canLearnNow);offerPlayerMove(id);handleGameBack();ok(RUN.modalOpen&&RUN.pendingMoves.has(id),'lost offer');box.querySelector('#btn-skip-move').click();
 let plays=0,stops=0;bgmAudio={paused:false,pause(){stops++;this.paused=true},play(){plays++;this.paused=false;return Promise.resolve()}};
 document.hidden=true;suspendBattle();suspendBattle();restoreForeground();ok(stops===1&&!plays&&RUN.paused,'hidden');handleGameBack();ok(RUN.paused,'hidden back');document.hidden=false;restoreForeground();restoreForeground();ok(plays===1&&RUN.paused,'foreground');
 handleGameBack();endRun(false);handleGameBack();ok(!RUN,'result back');
}`,context);console.log('PASS menu / pause / pending offer / audio lifecycle / results');

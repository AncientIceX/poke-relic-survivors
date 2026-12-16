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
 startRun();const box=document.getElementById('modal-box');
 const ok=(a,b)=>{if(!a)throw Error(b)};
 const [a,b,c]=STARTER_LEARNSETS[RUN.baseId].tmMoves.filter(canLearnNow);
 offerPlayerMove(a);offerPlayerMove(a);offerPlayerMove(b);
 ok(RUN.modalQueue.length===1,'duplicate queued');
 const stale=box.querySelector('[data-replace]');box.querySelector('#btn-skip-move').click();
 stale.click();ok(canLearnNow(a)&&RUN.modalOpen,'stale accept');
 const pick=box.querySelector('[data-replace]');pick.click();pick.click();ok(!canLearnNow(b)&&!RUN.modalOpen,'single accept');
 offerPlayerMove(a);box.querySelector('[data-replace]').click();ok(!canLearnNow(a),'retry');
 const bad=Object.keys(MOVES_DB).map(Number).find(i=>canLearnNow(i)&&!STARTER_LEARNSETS[RUN.baseId].tmMoves.includes(i));
 RUN.fieldTMs=[{x:RUN.x,y:RUN.y,moveId:bad}];updateRun(.02);ok(!RUN.modalOpen,'bad teaching item');
 offerPlayerMove(c);const old=box.querySelector('[data-replace]');endRun(false);box.querySelector('#retry-run').click();old.click();ok(RUN.moves.length===1,'cross-run accept');
}`,context);console.log('PASS duplicate, stale clicks, retry, invalid teaching item, cross-run');

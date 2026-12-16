// node tools/check-moves.cjs [path/to/vs-game.js] — trusted local scripts only.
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
const {data,db}=vm.runInContext('({data:ALLY_DATA,db:MOVES_DB})',context);
const load=name=>JSON.parse(fs.readFileSync(path.join(__dirname,'../assets/www/data',name+'.json'),'utf8'));
const dex=new Map(load('pokemon').map(r=>[r.id,r])),ls=load('learnsets');
let evos=0;
for(const [key,row] of Object.entries(data)){
 assert.deepEqual(JSON.parse(JSON.stringify(row.moves)),(ls[key]||[]).filter(([mid])=>db[mid]&&mid!==165));
 if(row.evolution){const [id,lv]=row.evolution,r=dex.get(id);assert.deepEqual([r.evoFrom,r.evoLevel,r.evoTrigger],[Number(key),lv,'level-up']);evos++;}
}
vm.runInContext(`{
 startRun(); const box=document.getElementById('modal-box');
 const add=(id,lv)=>{const c=createCompanion(id,lv);RUN.companions.push(c);return c;};
 const up=c=>gainCompanionXp(c,c.xpNeed);
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 const a=add(54,8);up(a);check(a.moves.includes(154)&&!RUN.paused,'free slot');
 queueAllyMoveLearning(a,154);check(new Set(a.moves).size===a.moves.length,'duplicate');
 while(a.level<17)up(a);const before=a.moves.join();up(a);
 check(RUN.paused&&a.moves.length===4&&a.moves.join()===before,'no automatic replacement');
 box.querySelector('#keep-old').click();check(!RUN.paused&&before===a.moves.join(),'decline');
 const b=add(54,17);up(b);const btn=box.querySelectorAll('[data-slot]')[2];btn.click();
 check(!RUN.paused&&b.moves[2]===428&&b.moveId===428&&b.moves.length===4,'replace');
 const timer=b.timer;document.getElementById('hud-comps').children[1].click();
 check(b.moveId===b.moves[3]&&b.timer===timer,'switch without cooldown refund');
 b.hp=0;up(b);check(b.level===18,'fainted');
 const c=add(129,14);up(c);check(c.moves.join()==='33','remove fallback');
 while(c.level<20)up(c);check(c.moves.join()==='33,44'&&c.speciesId===130,'inherit and learn evolution move');
}`,context);
console.log('Moves PASS:',Object.keys(data).length,'tables,',evos,'evolution links, learn/decline/replace/switch/faint');

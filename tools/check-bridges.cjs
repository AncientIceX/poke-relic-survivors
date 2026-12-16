const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const script=fs.readFileSync(__dirname+'/../assets/www/assets/vs-game.js','utf8');
const api=vm.runInNewContext('const WORLD_SIZE=126000;'+script.slice(script.indexOf('function worldClip('),script.indexOf('function worldBirth('))+';({riverX,moveToward,terrainAt})');
let total=0,fail=0;
for(let n=0;n<9;n++)for(let y=200;y<124000;y+=2200)for(let sign of [-1,1]){
 const x=api.riverX(n,y),a={x:x+sign*150,y};
 for(let i=0;i<1000;i++){api.moveToward(a,x-sign*150,y,3,false);assert.notEqual(api.terrainAt(a.x,a.y),'deep');if(Math.hypot(a.x-x+sign*150,a.y-y)<4)break}
 total++;if(Math.hypot(a.x-x+sign*150,a.y-y)>=4)fail++;
}console.log({total,fail});assert.equal(fail,0);

const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync(__dirname+'/../assets/www/assets/vs-game.js','utf8');
const run={time:0,zone:0,phase:'白天',seed:1};const w=vm.runInNewContext(src.slice(src.indexOf('const climateNames ='),src.indexOf('function worldStep(dt)'))+';({setWeather,weatherFactor,climateTick})',{RUN:run});
for(let zone=0;zone<9;zone++)for(let i=0;i<10000;i++){
 Object.assign(run,{zone,seed:i,time:i*2.3,phase:i%2?'白天':'夜晚'});w.climateTick(0);const natural=run.weather;
 assert(run.weatherLeft>0&&run.weatherLeft<=45);if(i%2===0)assert.notEqual(natural,'晴天');
 w.setWeather('雨天',1);assert.equal(w.weatherFactor('fire'),.85);assert.equal(w.weatherFactor('water'),1.15);w.climateTick(1);assert.equal(run.weather,natural);
}
console.log('Weather OK: 90000 samples, rain multipliers, override expiry');

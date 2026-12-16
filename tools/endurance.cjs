const fs=require('node:fs'),vm=require('node:vm');
const code=fs.readFileSync(__dirname+'/check-game.cjs','utf8').split('checkFinite(run);\nchoose();')[0];
const play=vm.compileFunction(code.replace('seed = 12345','seed = rngSeed').replace('startRun();',`vm.runInContext('SAVE.maxLevel=22;SAVE.bossKills=3;SAVE.selectedDiff="'+difficulty+'"',context);startRun();`)+`
for(let i=0;i<limit*20&&!run.over;i++){
 now+=50;if(i%20===0){const k=['KeyD','KeyS','KeyA','KeyW'],j=i/20%4;listeners.get('keyup')({code:k[(j+3)%4]});listeners.get('keydown')({code:k[j]});}
 updateRun(.05);if(run.over)break;choose();if(i%1200===0){render2D();checkFinite(run);}
}
console.log(run.diff.id,run.time,run.kills,run.cause);assert(run.time>0&&run.kills>0&&run.diff.id===difficulty);if(limit>=3600)assert(run.over,"full-run timeout");checkFinite(run);console.log(JSON.stringify({difficulty,rngSeed,seconds:Math.round(run.time),level:run.level,kills:run.kills,round:run.bossRound,over:run.over,cause:run.cause}));`,['require','__dirname','process','rngSeed','difficulty','limit']);
play(require,__dirname,process,Number(process.env.SEED||12345),process.env.DIFF||'n1',Number(process.env.LIMIT||1800));

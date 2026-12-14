import {writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
// Re-run the original numerical contracts with the V21 production character.
const shared=['assembly','face-oral-integration','eyes','eye-depth-integrity','eye-occlusion','hair-collision','hair-motion'];
const jobs=[
 ['v18-eye-contour'],['v18-lid-contact'],
 ...shared.map(name=>['v11-'+name]),['v11-eye-occlusion','--near'],
 ['v12-hair-finish'],['v13-hair-groom'],['v13-groom-pack'],['v13-gaze'],['v13-eye-socket'],['v13-eye-socket','--far-detail'],
 ['v16-oral'],['v16-gesture'],
 ['v15-expression','validation-v21/expression.json'],['v15-wind-hair','validation-v21/hair/wind.json'],['v15-wind-cloth','validation-v21/cloth/wind.json'],
 ['v13-run','validation-v21/run.json'],['secondary-motion','validation-v21/cloth'],
 ['v8-motion','--output','validation-v21/locomotion.json'],['world-v8-integration']
];
for(const [name,...args] of jobs){
  const unit=[name,...args].join(' ');
  const result=spawnSync(process.execPath,['tests/'+name+'.mjs',...args],{env:{...process.env,RICEWIND_ART_VERSION:'21',RICEWIND_VALIDATION_DIR:'validation-v21'},encoding:'utf8'});
  if(result.status!==0){
    console.error(unit,result.stdout.slice(-3000),result.stderr,result.error||'');
    process.exitCode=1;
  }else{
    if(name==='v16-gesture'){
      const report=JSON.parse(result.stdout);
      if(!report.passed)throw Error(unit);
      writeFileSync('validation-v21/gesture.json',JSON.stringify(report,null,2)+'\n');
    }
    console.log('PASS',unit);
  }
}

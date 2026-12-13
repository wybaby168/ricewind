import {spawnSync} from 'node:child_process';
// Re-run the original numerical contracts with the paired V13 production meshes.
const shared=['assembly','face-oral-integration','eyes','eye-depth-integrity','eye-occlusion','hair-collision','hair-motion'];
const jobs=[
 ...shared.map(name=>['v11-'+name]),['v11-eye-occlusion','--near'],
 ['v12-hair-finish'],['v13-hair-groom'],['v13-groom-pack'],['v13-gaze'],['v13-eye-socket'],
 ['v13-run','validation-v13/run.json'],['secondary-motion','validation-v13/cloth'],
 ['v8-motion','--output','validation-v13/locomotion.json']
];
for(const [name,...args] of jobs){
  const unit=[name,...args].join(' ');
  const result=spawnSync(process.execPath,['tests/'+name+'.mjs',...args],{env:{...process.env,RICEWIND_ART_VERSION:'13'},encoding:'utf8'});
  if(result.status!==0){
    console.error(unit,result.stdout.slice(-3000),result.stderr,result.error||'');
    process.exitCode=1;
  }else console.log('PASS',unit);
}

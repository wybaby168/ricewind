import {spawnSync} from 'node:child_process';
// Re-run the original numerical contracts with the paired V12 production meshes.
const shared=['assembly','face-oral-integration','eyes','eye-depth-integrity','eye-occlusion','hair-collision','hair-motion'];
for(const unit of [...shared.map(name=>'v11-'+name),'v12-hair-finish']){
  const result=spawnSync(process.execPath,['tests/'+unit+'.mjs'],{env:{...process.env,RICEWIND_ART_VERSION:'12'},encoding:'utf8'});
  if(result.status!==0){
    console.error(unit,result.stdout.slice(-3000),result.stderr,result.error||'');
    process.exitCode=1;
  }else console.log('PASS',unit);
}

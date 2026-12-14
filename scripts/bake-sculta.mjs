// Compile Sculta solids into small meridians and an indexed clasp. No
// runtime parser, Wasm, texture, second eye rig or network dependency.
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const sculta=process.env.SCULTA||'sculta', check=process.argv.includes('--check');
const scratch=mkdtempSync(join(tmpdir(),'hinako-'));
const digest=data=>createHash('sha256').update(data).digest('hex');
const read=file=>readFileSync(file,'utf8');
const report={version:execFileSync(sculta,['--version'],{encoding:'utf8'}).trim(),sources:{}};
function save(file,data){
 if(check)assert.equal(digest(readFileSync(file)),digest(data),'Out of date: '+file);
 else writeFileSync(file,data);
}
function solid(name){
 const file='art/sculta/'+name+'.sculta',input=read(file),path=join(scratch,name);
 const compile=ext=>execFileSync(sculta,['eval','--strict','--scene','--out',path+'.'+ext],{input,encoding:'utf8'});
 const log=compile('obj');
 assert.ok(!log.includes('WARN'));
 const parts={};let part,count=0;
 for(const line of read(path+'.obj').split('\n')){
  const [kind,...values]=line.split(/\s+/);
  if(kind==='o')part=parts[values[0]]={vertices:[],indices:[],first:count};
  if(kind==='v'){part.vertices.push(values.map(Number));count++;}
  if(kind==='f'){
   const ids=values.map(v=>Number(v.split('/')[0])-1-part.first);
   assert.ok(ids.every(i=>i>=0&&i<part.vertices.length));
   for(let i=1;i+1<ids.length;i++)part.indices.push(ids[0],ids[i],ids[i+1]);
  }
 }
 const metrics={};
 for(const [key,mesh] of Object.entries(parts)){
  const row=log.split('\n').find(l=>l.startsWith('- '+key+':'));
  assert.ok(row?.includes('WT=ok NM=0 B=0'),key);
  metrics[key]={vertices:mesh.vertices.length,triangles:mesh.indices.length/3,closed:true,
   nonManifoldEdges:0,genus:Number(row.match(/g=(\d+)/)[1])};
 }
 compile('glb');
 const glb=readFileSync(path+'.glb');
 save('art/sculta/'+name+'.glb',glb);
 report.sources[name]={sha256:digest(input),glbSHA256:digest(glb),parts:metrics};
 return parts;
}
function inject(file,key,object){
 const begin='// Sculta bake: '+key, end='// End Sculta bake';
 const source=read(file),start=source.indexOf(begin),stop=source.indexOf(end,start);
 assert.ok(start>=0&&stop>start);
 const data=Object.entries(object).map(([k,v])=>' '+k+':'+JSON.stringify(v)).join(',\n');
 save(file,source.slice(0,start)+begin+'\nconst '+key+'={\n'+data+'\n};\n'+source.slice(stop));
}
try{
 solid('portrait');
 const eye=solid('eye'),profiles={};
 for(const name of ['sclera','iris','pupil','cornea']){
  const meridian=eye[name].vertices.filter(([x,y])=>x>=0&&y===0).map(([x,,z])=>[x,z]);
  // The last two sections close the solid behind each optical surface.
  profiles[name]=meridian.slice(name==='sclera'?0:2).reverse();
 }
 const {sclera,iris,pupil,cornea}=profiles;
 assert.deepEqual(iris[0],pupil.at(-1));
 assert.equal(sclera[0][0],0);assert.equal(sclera.at(-1)[0],0);
 assert.ok(sclera.some(([x])=>x===iris.at(-1)[0]));
 assert.ok(cornea[0][1]+sclera.at(-1)[1]<.22);
 inject('src/eye-parts.js','eyeSections',profiles);
 // Sculta's thick sheet stores a front/back pair at each grid point.
 // Collapse it to its median surface for the double-sided strand shader.
 const {nape}=solid('nape'),rows=5,cols=29,positions=[];
 assert.equal(nape.vertices.length,2*rows*cols);
 for(let i=0;i<nape.vertices.length;i+=2){
  const a=nape.vertices[i],b=nape.vertices[i+1];
  assert.ok(Math.abs(Math.hypot(...a.map((v,j)=>v-b[j]))-.36)<.0001);
  positions.push(...[0,2,1].map(j=>Math.round((a[j]+b[j])*50)));
 }
 inject('src/hair-modules.js','napeShell',{rows,cols,positions});
 const {clasp}=solid('barrette');
 assert.equal(report.sources.barrette.parts.clasp.genus,1);
 inject('src/hair-modules.js','claspMesh',{
  microns:clasp.vertices.flatMap(p=>p.map(n=>Math.round(n*1000))),indices:clasp.indices});
 save('validation-v18/sculta.json',JSON.stringify(report,null,2)+'\n');
 console.log(report.version,'verified',Object.values(report.sources).flatMap(s=>Object.keys(s.parts)).join(', '));
}finally{rmSync(scratch,{recursive:true,force:true});}

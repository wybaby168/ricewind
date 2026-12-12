// Regression for V10's inner orbital surfaces being pulled through the eye.
// This inspects production evaluated geometry rather than assuming a record count.
import {artVersion, validationDir} from './character-runtime.mjs';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {THREE as T,createCharacter,root,sourceRoot,headAssetPath,hairAssetPath} from './character-runtime.mjs';
const rider=await createCharacter(),face=rider.parts.face,graft=rider.parts.headGraft,checks=[];
const check=(name,passed,detail={})=>{checks.push({name,passed,...detail});if(!passed)throw new Error(name+': '+JSON.stringify(detail));};
face.setExpression({blink:0,mouthOpen:0,gazeX:0,gazeY:0});
const inner=[];let maximumNeutralFit=0;
for(const level of face.levels){
 const g=level.mesh.geometry,c=g.attributes.hinakoCanonical,p=g.attributes.position;
 maximumNeutralFit=Math.max(maximumNeutralFit,level.metrics.neutralLidFitMax);
 for(let i=0;i<c.count;i++){
  const x=c.getX(i),y=c.getY(i),z=c.getZ(i);
  if(Math.abs(x)>.018&&Math.abs(x)<.050&&y>.794&&y<.813&&z>.060&&z<.077){inner.push({level,index:i,neutral:new T.Vector3().fromBufferAttribute(p,i)});}
 }
}
check('neutral eyelid fitting does not extrude inner orbital layers',maximumNeutralFit<.003,{maximumNeutralFit,limit:.003});
check('test includes hidden orbital surfaces at both head levels',inner.length>50&&new Set(inner.map(p=>p.level.lod)).size===2,{vertices:inner.length});
let maximumHiddenMotion=0;
for(const blink of[.25,.5,.75,1,0]){
 face.setExpression({blink,mouthOpen:0,gazeX:.10,gazeY:.045});
 for(const sample of inner){const current=new T.Vector3().fromBufferAttribute(sample.level.mesh.geometry.attributes.position,sample.index);maximumHiddenMotion=Math.max(maximumHiddenMotion,current.distanceTo(sample.neutral));}
}
check('blinking leaves inner orbital surfaces in their original position',maximumHiddenMotion<1e-7,{maximumHiddenMotion,poses:5});
check('corneal reflection is non-emissive and leaves depth untouched',face.eyes.every(e=>e.cornea.material.emissive.getHex()===0&&e.cornea.material.depthWrite===false&&e.cornea.material.color.getHex()===0));
const headPath=headAssetPath;
const report={version:artVersion,passed:checks.every(c=>c.passed),checks,headAsset:path.basename(headPath),hairAsset:path.basename(hairAssetPath),hairSHA256:crypto.createHash('sha256').update(fs.readFileSync(hairAssetPath)).digest('hex'),headSHA256:crypto.createHash('sha256').update(fs.readFileSync(headPath)).digest('hex'),sourceHashes:Object.fromEntries(['eye-parts.js','facial-rig.js'].map(name=>[name,crypto.createHash('sha256').update(fs.readFileSync(path.join(sourceRoot,name))).digest('hex')])),limits:['Finite geometry regression for the previously observed inner-layer extrusion; separate ray occlusion and rendered review remain required.']};
const output=path.resolve(process.argv[2]||path.join(root,validationDir+'/eyes/depth-integrity.json'));fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');rider.dispose();console.log(JSON.stringify({output,passed:report.passed,checks:checks.length,maximumNeutralFit,maximumHiddenMotion}));

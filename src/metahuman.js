/* Ricewind facial controls. Only the bundled, fixed-layout DNA is evaluated.
 * The retopologized surface is carried by the head GLB. Native muscle fields
 * are sampled once at bind time. The behaviour layer runs locally. */
(function(){
'use strict';
const bound=window.HinakoRig={backend:'loading',version:'13.2.9',inputs:20,correctives:8,profile:window.RICEWIND_DNA?.profile};
const fields=window.RICEWIND_DNA?.muscles;
if(fields){
 bound.surface=fields.surface;
 // The two skin layouts sample the very same three displacement fields.
 // Values are quantized to ten micrometres in canonical head coordinates.
 bound.motion=(kind,x,y,out)=>{
  const g=fields[kind];
  const fx=Math.max(0,Math.min(g.cols-1,(x*1000-g.x)/g.steps));
  const fy=Math.max(0,Math.min(g.rows-1,(y*1000-g.y)/g.steps));
  const i=Math.min(g.cols-2,Math.floor(fx)),j=Math.min(g.rows-2,Math.floor(fy));
  const ax=fx-i,ay=fy-j,a=g.values,k=(i+j*g.cols)*3,l=k+g.cols*3;
  for(let n=0;n<3;n++){
   const lo=a[k+n]+(a[k+n+3]-a[k+n])*ax;
   const hi=a[l+n]+(a[l+n+3]-a[l+n])*ax;
   out.setComponent(n,(lo+(hi-lo)*ay)/fields.scale);
  }
  return out;
 };
}
function bytes(data){
 const raw=atob(data),array=new Uint8Array(raw.length);
 for(let i=0;i<raw.length;i++)array[i]=raw.charCodeAt(i);
 return array;
}
bound.ready=(async()=>{
 try{
  const pack=window.RICEWIND_DNA;
  const {instance}=await WebAssembly.instantiate(window.RICEWIND_LOADERS.gunzipSync(bytes(pack.wasm)));
  const w=instance.exports,dna=bytes(pack.dna);
  w._initialize();
  if(dna.length>65536)throw Error('DNA size');
  new Uint8Array(w.memory.buffer,w.dnaBytes(),dna.length).set(dna);
  if(w.bindFace(dna.length)!==20)throw Error('DNA behaviour does not match the face controls');
  const input=new Float32Array(w.memory.buffer,w.controls(),20);
  const output=new Float32Array(w.memory.buffer,w.result(),64);
  bound.solve=(raw,lod)=>{
   input.set(raw);
   if(w.solveFace(lod)!==64)throw Error('Facial rig output size');
   return output;
  };
  bound.backend='OpenRigLogic';
 }catch(error){
  // A browser may disallow WASM. Keep the procedural seam solver available.
  bound.backend='procedural';console.warn('Facial runtime unavailable',error.message);
 }finally{delete window.RICEWIND_DNA;}
})();
window.createHinakoChannels=function(){
 const input=new Float32Array(20),output=new Float32Array(64);
 const info={backend:bound.backend,version:bound.version,solves:0,lod:0,creator:!!bound.profile,cheekL:0,cheekR:0,nostril:0,round:0};
 const unit=x=>Math.min(1,Math.max(0,x));
 function solve(blink,open,gazeX,gazeY,smile,tongue,brow,purse,lod,breath){
  if(!bound.solve)return null;
  const lift=unit(brow),cheek=smile*(.65+.35*smile);
  const air=breath?unit(.5+.5*breath.expansion/(1+1.85*breath.effort))*(.13+.87*breath.effort):0;
  // Subject-left is positive X. Cheek engagement has a slight lateral bias,
  // with the high point arriving after the lip corners start their travel.
  input[0]=input[1]=blink;
  input[2]=input[3]=smile;
  input[4]=unit(cheek*1.035);input[5]=cheek*.962;
  input[6]=lift;input[7]=lift*.955;
  input[8]=unit(lift*.73+unit(gazeY*10)*.10);
  input[9]=unit(lift*.78+unit(gazeY*10)*.087);
  input[10]=open;input[11]=unit(purse);input[12]=unit(tongue);input[13]=unit(-brow);
  input[14]=unit(10*gazeY);input[15]=unit(-10*gazeY);
  input[16]=unit(gazeX/.16);input[17]=unit(-gazeX/.16);
  input[18]=air;input[19]=air*.96;
  output.set(bound.solve(input,lod));
  info.solves++;info.lod=lod;info.backend=bound.backend;
  info.cheekL=output[20];info.cheekR=output[21];info.nostril=output[18];info.round=output[26];
  return output;
 }
 return {solve,info};
};
})();

// Offline and web builds use identical 24 kHz mono PCM. Only build.mjs reads
// WAV headers. Expanding the tiny bank on the first sound gesture keeps the
// sample offsets exact and needs neither a codec nor a network round trip.
(function(){
 'use strict';
 function unpack(ctx,encoded){
  const bytes=atob(encoded),buffer=ctx.createBuffer(1,bytes.length/2,24000);
  const samples=buffer.getChannelData(0);
  for(let i=0;i<samples.length;i++){
   const value=bytes.charCodeAt(2*i)|(bytes.charCodeAt(2*i+1)<<8);
   samples[i]=((value<<16)>>16)/32768;
  }
  return buffer;
 }
 window.createHinakoVoice=function({ctx,output,ambience}){
  const data=window.RICEWIND_PCM,clip=unpack(ctx,data.greeting);
  const breath=window.createHinakoBreath({ctx,output,buffer:unpack(ctx,data.breath)});
  const {lead}=window.HinakoGreeting;
  const metrics={starts:0,playing:false,seconds:0,duration:clip.duration,offset:0,breath:breath.metrics};
  let current=null;
  function stop(){
   breath.stop();
   metrics.playing=false;
   if(!current)return;
   const {source,level}=current,now=ctx.currentTime;
   current=null;
   level.gain.cancelScheduledValues(now);
   level.gain.setTargetAtTime(0,now,.004);
   source.stop(now+.025);
   ambience.gain.setTargetAtTime(1,now,.16);
  }
  function begin(elapsed){
   const now=ctx.currentTime,offset=Math.max(0,elapsed-lead);
   const when=now+Math.max(0,lead-elapsed),source=ctx.createBufferSource(),level=ctx.createGain();
   source.buffer=clip;
   source.connect(level);level.connect(output);
   level.gain.value=0;
   level.gain.setTargetAtTime(1.96,when,.004);
   source.onended=()=>{source.disconnect();level.disconnect();};
   source.start(when,offset);
   current={source,level,origin:now-elapsed};
   metrics.starts++;metrics.offset=offset;
   breath.stop();
   ambience.gain.setTargetAtTime(.52,now,.11);
  }
  function sync(greeting,elapsed){
   if(!greeting||ctx.state!=='running'){
    if(current)stop();
    return elapsed;
   }
   // Keep the clock through the quiet intake and the final smile. A new
   // source after pause/unmute picks up mid-sentence at the same sample.
   if(!current&&elapsed<lead+clip.duration)begin(elapsed);
   if(!current)return elapsed;
   const t=ctx.currentTime-current.origin;
   metrics.seconds=t-lead;
   metrics.playing=metrics.seconds>=0&&metrics.seconds<clip.duration;
   return t;
  }
  return {metrics,breath,sync,stop};
 };
})();

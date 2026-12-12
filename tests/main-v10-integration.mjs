// Execute the production main.js closure with small DOM/audio/renderer doubles.
// These checks exercise controls and scheduling, not GPU output or perceived FPS.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const source = fs.readFileSync(path.join(root, 'src/main.js'), 'utf8');
const listeners = new Map(), nodes = new Map(), calls = { toast: [], walk: [], ride: [], size: [], sound: [], soundEnabled: [], habitat: 0, renders: 0, resumeCaught: 0 };
function node(id) {
  if (!nodes.has(id)) {
    const classes = new Set();
    nodes.set(id, { id, style: {}, dataset: {}, children: [], innerHTML: '', textContent: '', width: 1280, height: 720,
      classList: { add: (...s) => s.forEach(k => classes.add(k)), remove: (...s) => s.forEach(k => classes.delete(k)), contains: s => classes.has(s), toggle: (s, value) => { const on = value ?? !classes.has(s); if (on) classes.add(s); else classes.delete(s); return on; } },
      setAttribute() {}, getContext: () => ({ canvas: { width: 336, height: 286 } }), querySelector: () => ({ innerHTML: '<svg></svg>' }),
      addEventListener(type, fn) { listeners.set(id + ':' + type, fn); }, append() {}, replaceChildren() {}, setPointerCapture() {} });
  }
  return nodes.get(id);
}
const doc = { hidden: false, activeElement: null, body: node('body'), getElementById: node, querySelectorAll: () => [], addEventListener: (type, fn) => listeners.set('document:' + type, fn), createElement: name => node(name), createTextNode: text => ({ text }) };
const win = { THREE: { ...THREE }, devicePixelRatio: 1, addEventListener: (type, fn) => listeners.set('window:' + type, fn) };
const sandbox = { window: win, document: doc, console, localStorage: { getItem: () => null, setItem() {} }, setTimeout: () => 1, clearTimeout() {}, performance, innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1, HTMLInputElement: class {}, atob,
  requestAnimationFrame(fn) { if (fn.name !== 'frame') fn(0); return 1; }, Uint8Array, Float32Array };
const expose = `window.__test={bind,greet,syncAvatar,ensureAudio,resumeAudio,syncAudioGate,toggleSound,updateAudio,setPause,setQuality,updateAdaptiveResolution,resetPerformanceWindow,frame,loadModelAssets,
  get:()=>({started,paused,settings,memoryOpen,pageFocused,audioEnabled,audioSys,gesture,gestureUntil,gameTime,quality,fps,adaptive:{...adaptive}}),
  set:o=>{if('started'in o)started=o.started;if('paused'in o)paused=o.paused;if('settings'in o)settings=o.settings;if('memoryOpen'in o)memoryOpen=o.memoryOpen;if('pageFocused'in o)pageFocused=o.pageFocused;if('audioEnabled'in o)audioEnabled=o.audioEnabled;if('audioSys'in o)audioSys=o.audioSys;if('gesture'in o)gesture=o.gesture;if('gestureUntil'in o)gestureUntil=o.gestureUntil;if('gameTime'in o)gameTime=o.gameTime;if('lastAvatarMode'in o)lastAvatarMode=o.lastAvatarMode;if('weather'in o)weather=o.weather;if('wetness'in o)wetness=o.wetness;},
  runtime:o=>{renderer=o.renderer;composer=o.composer;world=o.world;rider=o.rider;physics=o.physics;play=o.play;sun=o.sun;camera=o.camera;Object.assign(env,o.env||{});},
  quiet:fn=>{updateUI=()=>{};toast=(text,title)=>fn(text,title);}
};`;
assert(source.includes('requestAnimationFrame(init);')); vm.createContext(sandbox); vm.runInContext(source.replace('requestAnimationFrame(init);', expose), sandbox);
const test = win.__test; test.quiet((text, title) => calls.toast.push({ text, title }));
const renderer = { ratio: 1, domElement: node('canvas'), shadowMap: {}, info: { reset() {} }, capabilities: { getMaxAnisotropy: () => 8 }, setPixelRatio(v) { this.ratio = v; }, getPixelRatio() { return this.ratio; }, setSize(w, h) { calls.size.push([w, h, this.ratio]); this.domElement.width = Math.floor(w * this.ratio); this.domElement.height = Math.floor(h * this.ratio); }, render() { calls.renders++; } };
const actor = { x: 0, y: 0, z: 0, heading: 0, speed: 0, surface: 'wood', grounded: true }, bike = { x: 0, y: 0, z: 0, heading: 0, surface: 'road', speed: 0 };
const play = { mode: 'walk', actor, bikePark: bike, clearMotion() {}, serialize: () => ({}) };
const rider = { bike: new THREE.Group(), character: new THREE.Group(), transitioning: false, metrics: { walkBlend: 1, footstepSerial: 7, lastFootstepSide: -1, footContacts: [{ side: -1, grounded: true }], walkPhase: .24 }, setMode() {}, setQuality() {}, updateBike() {}, update(s) { calls.ride.push(s); }, updateWalk(s) { calls.walk.push(s); } };
const world = { setQuality() {}, interactionSpots: [], getSoundEnvironment() { calls.habitat++; return { waterDistance: 4, waterPan: -.3, waterStrength: .28, vegetation: .65 }; } };
test.runtime({ renderer, composer: null, world, rider, physics: { state: bike }, play, sun: { shadow: { mapSize: { set() {} }, map: null } }, camera: { aspect: 1, updateProjectionMatrix() {} }, env: { daylight: 0, night: 1, wind: 2.4 } });
test.set({ started: true, paused: false, lastAvatarMode: 'walk', gameTime: 20, gestureUntil: 0 });
const checks = [];
function check(name, fn) { fn(); checks.push(name); }
check('G greeting is accepted only after dismounting and standing still', () => {
  play.mode = 'ride'; test.greet(); assert.equal(test.get().gesture, '');
  play.mode = 'walk'; actor.speed = .5; test.greet(); assert.equal(test.get().gesture, '');
  actor.speed = 0; rider.transitioning = true; test.greet(); assert.equal(test.get().gesture, '');
  rider.transitioning = false; test.greet(); assert.equal(test.get().gesture, 'greet'); assert.equal(test.get().gestureUntil, 23.8); assert.equal(calls.walk.at(-1).gesture, 'greet');
  assert(calls.toast.at(-1).text.includes('风')); assert.equal(calls.toast.at(-1).title, '阳菜子');
});
check('a greeting cannot interrupt another gesture and ends on movement', () => {
  const count = calls.walk.length; test.greet(); assert.equal(calls.walk.length, count);
  actor.speed = .3; test.syncAvatar(.016); assert.equal(test.get().gesture, ''); assert.equal(calls.walk.at(-1).gesture, ''); actor.speed = 0;
});
check('unsupported Web Audio falls back to a playable silent game', () => { test.set({ audioSys: null, audioEnabled: true }); test.ensureAudio(); assert.equal(test.get().audioEnabled, false); assert.equal(test.get().audioSys, null); });
function param(value = 0) { return { value, setTargetAtTime(v) { this.value = v; }, setValueAtTime(v) { this.value = v; } }; }
const audio = { ctx: { currentTime: 5, resume() { return { catch(fn) { calls.resumeCaught++; fn(new Error('blocked until gesture')); } }; } }, master: { gain: param() }, audible: null, radioGain: { gain: param() }, nextRadio: 0, nextBird: 1000, nextHabitat: 0, habitat: {}, wind: { gain: { gain: param() }, filter: { frequency: param() } }, rain: { gain: { gain: param() } }, gravel: { gain: { gain: param() } }, soundscape: { setEnabled(v) { calls.soundEnabled.push(v); }, update(dt, s) { calls.sound.push(s); } } };
test.set({ audioSys: audio, audioEnabled: true, paused: false, pageFocused: true });
check('audio gate mutes paused, hidden and unfocused states, including open memory book', () => {
  test.syncAudioGate(); assert.equal(audio.master.gain.value, .28);
  for (const key of ['paused', 'pageFocused']) { test.set({ [key]: key === 'paused' }); test.syncAudioGate(); assert.equal(audio.master.gain.value, 0); test.set({ [key]: key !== 'paused' }); }
  doc.hidden = true; test.set({ memoryOpen: true }); test.syncAudioGate(); assert.equal(audio.master.gain.value, 0); doc.hidden = false; test.set({ memoryOpen: false }); test.syncAudioGate(); assert.equal(audio.master.gain.value, .28);
  test.resumeAudio(); assert.equal(calls.resumeCaught, 1);
});
check('soundscape receives actual animation contacts and the world water habitat', () => {
  actor.speed = 1.2; test.updateAudio(.016); const s = calls.sound.at(-1); assert.equal(s.footstepSerial, 7); assert.equal(s.lastFootstepSide, -1); assert.equal(s.surface, 'wood'); assert.equal(s.waterDistance, 4); assert.equal(s.waterStrength, .28); assert.equal(s.waterPan, -.3); assert.equal(audio.gravel.gain.gain.value, 0);
  rider.transitioning = true; test.updateAudio(.016); assert.equal(calls.sound.at(-1).grounded, false); rider.transitioning = false;
  for (let i = 0; i < 20; i++) { audio.ctx.currentTime += .001; test.updateAudio(.001); } assert.equal(calls.habitat, 1, 'habitat is sampled at most 20 times per second');
  play.mode = 'ride'; test.updateAudio(.016); assert(audio.gravel.gain.gain.value > 0); play.mode = 'walk'; actor.speed = 0;
});
check('manual quality preserves its upper resolution and a short slowdown does not toggle it', () => {
  test.setQuality('high', false); for (let i = 0; i < 240; i++) test.updateAdaptiveResolution(1 / 60); assert.equal(test.get().adaptive.scale, 1);
  for (let i = 0; i < 30; i++) test.updateAdaptiveResolution(1 / 20); assert.equal(test.get().adaptive.scale, 1); assert.equal(test.get().quality, 'high');
});
check('sustained foreground frame cost lowers resolution gradually within a readable floor', () => {
  for (let i = 0; i < 720; i++) test.updateAdaptiveResolution(1 / 20);
  assert.equal(test.get().adaptive.scale, .72); assert.equal(test.get().quality, 'high'); assert(test.get().adaptive.adjustments >= 4); assert.equal(renderer.ratio, .72);
});
check('background and pause cannot be mistaken for slow rendering', () => {
  const scale = test.get().adaptive.scale, adjustments = test.get().adaptive.adjustments;
  for (const state of ['hidden', 'paused', 'unfocused']) {
    doc.hidden = state === 'hidden'; test.set({ paused: state === 'paused', pageFocused: state !== 'unfocused' });
    for (let i = 0; i < 240; i++) test.updateAdaptiveResolution(.20);
    assert.equal(test.get().adaptive.scale, scale); assert.equal(test.get().adaptive.adjustments, adjustments);
  }
  doc.hidden = true; const before = calls.renders; test.frame(performance.now()); assert.equal(calls.renders, before);
  doc.hidden = false; test.set({ paused: false, pageFocused: true }); test.resetPerformanceWindow();
});
check('sustained recovered headroom restores resolution and never exceeds the chosen cap', () => {
  for (let i = 0; i < 7000; i++) test.updateAdaptiveResolution(1 / 60); assert.equal(test.get().adaptive.scale, 1); assert.equal(renderer.ratio, 1);
  test.setQuality('medium', false); assert.equal(renderer.ratio, 1); win.devicePixelRatio = 3; test.setQuality('high', false); assert.equal(renderer.ratio, 2); win.devicePixelRatio = 1;
});
check('G keyboard binding and the button call the same greeting action', () => {
  test.set({ gameTime: 100, gestureUntil: 0, gesture: '', paused: false, settings: false, memoryOpen: false }); test.bind();
  assert.equal(node('greetBtn').onclick, test.greet); const key = listeners.get('window:keydown'); key({ target: {}, code: 'KeyG', repeat: false, preventDefault() {} }); assert.equal(test.get().gesture, 'greet');
});
check('actual blur/visibility handlers mute even when a memory overlay prevents pausing', () => {
  test.set({ memoryOpen: true, paused: false, pageFocused: true }); doc.hidden = false; test.syncAudioGate();
  listeners.get('window:blur')(); assert.equal(audio.master.gain.value, 0);
  listeners.get('window:focus')(); assert.equal(audio.master.gain.value, .28);
  doc.hidden = true; listeners.get('document:visibilitychange')(); assert.equal(audio.master.gain.value, 0);
  doc.hidden = false; test.set({ memoryOpen: false }); listeners.get('document:visibilitychange')();
});
const loaded = [];
win.THREE.TextureLoader = class { async loadAsync(uri) { loaded.push(uri); return { clone() { return { ...this }; } }; } };
win.RICEWIND_ASSET_DATA = Object.fromEntries(['bark', 'road', 'wood', 'roof', 'ground', 'fabric', 'hair', 'mountainPanorama', 'hinakoTone', 'faceSkin', 'leaf', 'grass', 'forest'].map(k => [k, 'test:' + k]));
win.RICEWIND_CHARACTER_GLB = 'AA=='; win.RICEWIND_HEAD_GLB = 'AQ=='; win.RICEWIND_ORAL_GLB = 'Ag=='; win.RICEWIND_HAIR_GLB = 'Aw=='; win.RICEWIND_LOADERS = { GLTFLoader: class { async parseAsync() { return { animations: [{ name: 'walk' }, { name: 'idle' }] }; } } };
const assets = await test.loadModelAssets();
check('all four native Meshy assets reach the character and obsolete face/card textures stay unloaded', () => { for(const name of ['rig','head','hair','oral']) assert(assets.meshy[name]); assert.equal(assets.hinakoTone.colorSpace, THREE.SRGBColorSpace); assert.equal(assets.mountainPanorama.colorSpace, THREE.SRGBColorSpace); for(const name of ['faceSkin','leaf','grass','forest']) assert(!loaded.includes('test:'+name)); assert.equal(loaded.length,9); });
const report = { result: 'PASS', checks, adaptive: test.get().adaptive, materialLoadCount: loaded.length, soundHabitat: calls.sound.at(-1), limitations: ['DOM, AudioContext and renderer control logic are executed with doubles.', 'This is not a GPU frame-rate benchmark or a rendered visual review.'] };
fs.mkdirSync(path.join(root, 'validation-v10'), { recursive: true }); fs.writeFileSync(path.join(root, 'validation-v10/main-integration.json'), JSON.stringify(report, null, 2) + '\n'); console.log(JSON.stringify({ result: report.result, checks, adaptiveAdjustments: report.adaptive.adjustments, materialLoadCount: loaded.length }, null, 2));

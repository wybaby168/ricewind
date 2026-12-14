// Production soundscape with a clocked Web Audio graph mock. Tests audio-buffer
// reuse, material distinction, foot-contact scheduling and bounded node lifetime.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
class Param {
  constructor(value = 0) { this.value = value; this.calls = 0; }
  setValueAtTime(v) { this.value = v; this.calls++; }
  setTargetAtTime(v) { this.value = v; this.calls++; }
  cancelScheduledValues() {}
}
class Node {
  constructor(ctx) { this.ctx = ctx; this.connections = []; this.disconnected = false; ctx.nodes.push(this); }
  connect(n) { this.connections.push(n); return n; }
  disconnect() { this.connections.length = 0; this.disconnected = true; }
}
class Source extends Node {
  constructor(ctx) { super(ctx); this.playbackRate = new Param(1); this.loop = false; this.buffer = null; this.onended = null; this.started = false; this.stopAt = Infinity; ctx.sources.push(this); }
  start(at = 0, offset = 0) { assert(!this.started, 'one-shot sources cannot be restarted'); this.started = true; this.at = at; this.offset = offset; }
  stop(at = this.ctx.currentTime) { this.stopAt = Math.min(this.stopAt, at); }
}
class AudioContext {
  constructor() { this.sampleRate = 48000; this.currentTime = 0; this.state = 'running'; this.buffers = []; this.nodes = []; this.sources = []; }
  createBuffer(channels, length, sampleRate) { const b = { numberOfChannels: channels, length, sampleRate, duration: length / sampleRate, channels: Array.from({ length: channels }, () => new Float32Array(length)), getChannelData(i) { return this.channels[i]; } }; this.buffers.push(b); return b; }
  createBufferSource() { return new Source(this); }
  createGain() { const n = new Node(this); n.gain = new Param(1); return n; }
  createStereoPanner() { const n = new Node(this); n.pan = new Param(0); return n; }
  advance(seconds, deliverEvents = true) { this.currentTime += seconds; if (deliverEvents) for (const s of this.sources) if (!s.ended && s.stopAt <= this.currentTime) { s.ended = true; s.onended?.(); } }
}
const context = { window: {}, console, WeakMap, Math, Map, Float32Array, Number, Object, Array, Error };
vm.createContext(context); vm.runInContext(fs.readFileSync(path.join(root, 'src/soundscape.js'), 'utf8'), context);
const ctx = new AudioContext(), master = ctx.createGain(), sound = context.window.createRicewindSoundscape({ ctx, output: master });
const checks = [];
function check(name, fn) { fn(); checks.push(name); }
const base = { mode: 'walk', speed: 1.2, surface: 'road', grounded: true, walkBlend: 1, footstepSerial: 0, lastFootstepSide: -1, indoor: false, night: .8, wind: 2.4, wetness: 0, vegetation: .9, waterDistance: 6, waterPan: .5, heading: 0, windDirection: .8 };
let state = { ...base };
function advance(seconds, changes = {}, events = true) { state = { ...state, ...changes }; ctx.advance(seconds, events); sound.update(seconds, state); }
check('41 shared buffers are created once at 22.05 kHz', () => { assert.equal(ctx.buffers.length, 41); assert.equal(sound.metrics.bufferCount, 41); assert(ctx.buffers.every(b => b.sampleRate === 22050)); assert(sound.metrics.bufferBytes < 7 * 1024 * 1024); });
const stats = [];
check('every buffer contains finite, bounded, non-silent samples', () => {
  for (let bi = 0; bi < ctx.buffers.length; bi++) {
    const b = ctx.buffers[bi]; let sum = 0, peak = 0, checksum = 0;
    for (const channel of b.channels) for (let i = 0; i < channel.length; i++) { const v = channel[i]; assert(Number.isFinite(v)); peak = Math.max(peak, Math.abs(v)); sum += v * v; if (i % 47 === 0) checksum += v * (i + 1); }
    const rms = Math.sqrt(sum / (b.length * b.numberOfChannels)); assert(peak <= .78); assert(rms > .002);
    stats.push({ buffer: bi, duration: b.duration, channels: b.numberOfChannels, rms: +rms.toFixed(5), peak: +peak.toFixed(5), checksum: +checksum.toFixed(5) });
  }
  assert.equal(new Set(stats.slice(0, 32).map(s => s.checksum)).size, 32, 'all material / variant buffers differ');
});
check('loop seams have ordinary sample changes instead of a click', () => {
  for (const b of ctx.buffers.slice(-3)) for (const channel of b.channels) {
    const diffs = []; for (let i = 1; i < channel.length; i += 13) diffs.push(Math.abs(channel[i] - channel[i - 1])); diffs.sort((a, b) => a - b);
    assert(Math.abs(channel[0] - channel.at(-1)) < diffs[Math.floor(diffs.length * .995)] * 1.4 + .001);
  }
});
sound.update(1 / 60, state);
check('initial standing and repeated unchanged updates do not create a footstep', () => { for (let i = 0; i < 90; i++) advance(1 / 60, { speed: 0 }); assert.equal(sound.metrics.footstepsPlayed, 0); });
check('one rising animation contact serial produces one footstep', () => { advance(.3, { speed: 1.2, footstepSerial: 1 }); const count = sound.metrics.footstepsPlayed; assert.equal(count, 1); for (let i = 0; i < 20; i++) sound.update(0, state); assert.equal(sound.metrics.footstepsPlayed, count); advance(.3); assert.equal(sound.metrics.footstepsPlayed, count); });
check('all eight ground materials choose their own reusable sample bank', () => {
  for (const surface of ['road', 'soil', 'mud', 'grass', 'stone', 'wood', 'tatami', 'water']) advance(.40, { surface, footstepSerial: state.footstepSerial + 1, lastFootstepSide: -state.lastFootstepSide });
  assert.equal(Object.keys(sound.metrics.surfaceCounts).length, 8); assert.equal(sound.metrics.lastSurface, 'water'); assert.equal(ctx.buffers.length, 41);
});
check('ride mode, airborne state and zero-speed contacts produce no footsteps', () => {
  const before = sound.metrics.footstepsPlayed;
  advance(.5, { mode: 'ride', footstepSerial: state.footstepSerial + 1 });
  advance(.5, { mode: 'walk', grounded: false, footstepSerial: state.footstepSerial + 1 });
  advance(.5, { grounded: true, speed: 0, footstepSerial: state.footstepSerial + 1 });
  assert.equal(sound.metrics.footstepsPlayed, before);
});
check('pause and mute suppress transient scheduling, then resume without backlog', () => {
  const before = sound.metrics.footstepsPlayed; advance(.3, { speed: 1.2, paused: true, footstepSerial: state.footstepSerial + 1 }); assert.equal(sound.metrics.activeVoices, 0);
  sound.setEnabled(false); advance(4, { paused: false, footstepSerial: state.footstepSerial + 1 }); assert.equal(sound.metrics.footstepsPlayed, before);
  sound.setEnabled(true); advance(.3); assert.equal(sound.metrics.footstepsPlayed, before); advance(.4, { footstepSerial: state.footstepSerial + 1 }); assert.equal(sound.metrics.footstepsPlayed, before + 1);
});
check('water ambience fades to silence away from water and is sheltered indoors', () => {
  advance(.1, { waterDistance: 0, indoor: false }); const near = sound.metrics.levels.water; assert(near > .15);
  advance(.1, { indoor: true }); assert(sound.metrics.levels.water < near * .15);
  advance(.1, { indoor: false, waterDistance: 40 }); assert.equal(sound.metrics.levels.water, 0);
});
check('night/rain/indoors change insect activity instead of leaving constant noise', () => {
  advance(.1, { night: 1, wetness: 0, indoor: false, wind: 2 }); const dry = sound.metrics.levels.insects; assert.equal(sound.metrics.levels.cicadas, 0);
  advance(.1, { wetness: 1 }); assert(sound.metrics.levels.insects <= dry * .11);
  advance(.1, { wetness: 0, indoor: true }); assert(sound.metrics.levels.insects < dry * .09);
  advance(.1, { indoor: false, night: 0 }); assert(sound.metrics.levels.cicadas > .02);
});
check('sustained locomotion respects the eight-voice cap and releases ended nodes', () => {
  let serial = state.footstepSerial; for (let i = 0; i < 3600; i++) { if (i % 16 === 0) serial++; advance(1 / 60, { speed: 2.8, footstepSerial: serial, lastFootstepSide: i % 32 < 16 ? -1 : 1, night: .9, surface: 'grass' }); assert(sound.metrics.activeVoices <= 8); }
  assert(sound.metrics.insectCalls > 0); advance(1, { speed: 0, indoor: true }); assert.equal(sound.metrics.activeVoices, 0);
  assert(ctx.sources.filter(s => !s.loop && s.ended).every(s => s.disconnected), 'all completed one-shot sources disconnect'); assert.equal(ctx.buffers.length, 41);
});
check('late background events do not leak overdue source nodes', () => {
  advance(.3, { speed: 1.2, indoor: false, footstepSerial: state.footstepSerial + 1 }); advance(2, { speed: 0, indoor: true }, false); assert.equal(sound.metrics.activeVoices, 0);
});
check('a second module on the same context reuses all 41 AudioBuffers', () => {
  const copy = context.window.createRicewindSoundscape({ ctx, output: master }); assert.equal(copy.metrics.createdBank, false); assert.equal(ctx.buffers.length, 41); copy.dispose(); assert.equal(copy.metrics.loopSources, 0);
});
check('disposing stops and disconnects every owned node and is idempotent', () => {
  sound.dispose(); sound.dispose(); assert.equal(sound.metrics.activeVoices, 0); assert.equal(sound.metrics.loopSources, 0); assert(ctx.nodes.slice(1).every(n => n.disconnected));
});
const fallbackCtx = new AudioContext(), fallback = context.window.createRicewindSoundscape({ ctx: fallbackCtx, output: fallbackCtx.createGain() });
check('foot-contact fallback triggers only a false-to-true grounding transition', () => {
  const s = { ...base, footstepSerial: undefined, footContacts: [{ side: -1, grounded: true }, { side: 1, grounded: true }] };
  fallback.update(.016, s); fallbackCtx.advance(.2); fallback.update(.2, s);
  s.footContacts[0].grounded = false; fallbackCtx.advance(.2); fallback.update(.2, s);
  s.footContacts[0].grounded = true; fallbackCtx.advance(.2); fallback.update(.2, s); assert.equal(fallback.metrics.footstepsPlayed, 1);
  fallbackCtx.advance(.2); fallback.update(.2, s); assert.equal(fallback.metrics.footstepsPlayed, 1); fallback.dispose();
});
const report = { result: 'PASS', checks, bufferCount: sound.metrics.bufferCount, bufferBytes: sound.metrics.bufferBytes, bufferMiB: +(sound.metrics.bufferBytes / 1048576).toFixed(3), voiceCapacity: sound.metrics.voiceCapacity, peakVoices: sound.metrics.peakVoices, footstepsPlayed: sound.metrics.footstepsPlayed, insectCalls: sound.metrics.insectCalls, droppedVoices: sound.metrics.droppedVoices, reusableMaterialBanks: Object.keys(sound.metrics.surfaceCounts), stats, limits: ['Web Audio graph tested with a clocked mock, not a browser speaker/headphone listening session.', 'Only the procedural environment and footsteps are measured here. See v17-audio.mjs for the voice and breathing mix.'] };
const output = path.resolve(root, process.env.RICEWIND_VALIDATION_DIR || 'validation-v17');
fs.mkdirSync(output, { recursive: true });
fs.writeFileSync(path.join(output, 'soundscape.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ ...report, stats: `${stats.length} buffer measurements in soundscape.json` }, null, 2));

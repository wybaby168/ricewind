// Render the real bank, at phone and desktop audio rates, without hardware audio.
// Set RICEWIND_VALIDATION_DIR to save the resulting tracks for listening.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const bank = fs.readFileSync('src/assets/hinako-breath.wav');
assert.equal(bank.toString('ascii', 0, 4), 'RIFF');
assert.equal(bank.readUInt16LE(20), 1);
assert.equal(bank.readUInt16LE(22), 1);
assert.equal(bank.readUInt32LE(24), 24000);
assert.equal(bank.readUInt16LE(34), 16);
assert.ok(bank.length < 350000);
const dir = process.env.RICEWIND_VALIDATION_DIR;
if (dir) fs.mkdirSync(dir, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  for (const rate of [44100, 48000]) {
    const page = await browser.newPage();
    await page.addScriptTag({ path: 'src/hinako-breath.js' });
    const data = await page.evaluate(async ({ rate, base64, save }) => {
      let seed = rate;
      Math.random = () => ((seed = (Math.imul(1664525,seed) + 1013904223) >>> 0) / 4294967296);
      const ctx = new OfflineAudioContext(1, rate * 38, rate);
      const output = ctx.createGain();
      output.gain.value = .28;
      output.connect(ctx.destination);
      const buffer = await ctx.decodeAudioData(Uint8Array.from(atob(base64), c => c.charCodeAt(0)).buffer);
      const api = window.createHinakoBreath({ ctx, output, buffer });
      const events = [], gates = [];
      const breath = { phase: 0, effort: 0, bpm: 60 / 4.7 };
      let elapsed = 0, paused = false, played = 0;
      // Pump the game callback at 20 fps on the actual Web Audio clock.
      let next = ctx.suspend(.05);
      const render = ctx.startRendering();
      for (let i = 1; i < 760; ++i) {
        await next;
        const t = ctx.currentTime, dt = t - elapsed;
        elapsed = t;
        const ride = t >= 2 && t < 10, run = t >= 10 && t < 19;
        const demand = ride ? .65 : run ? 1 : 0;
        breath.effort += (demand - breath.effort) * (1 - Math.exp(-dt / (demand > breath.effort ? .84 : 3.15)));
        breath.bpm = 60 / 4.7 + 21.5 * breath.effort;
        breath.phase = (breath.phase + dt * breath.bpm / 60) % 1;
        if (t > 29.5 && t < 30) breath.phase = .95;
        if (t >= 30) {
          // Force a repeatable timing to interrupt a take partway through.
          breath.phase = (t - 30) % 2 / 2;
          breath.effort = .8;
          breath.bpm = 30;
        }
        const speaking = t > 30.30 && t < 31.38;
        const active = !(t > 32.30 && t < 33.38);
        const pause = t > 34.30 && t < 35.38;
        if ((speaking || !active || pause) && gates.length < Math.floor((t - 30) / 2) + 1) {
          gates.push(api.metrics.active);
        }
        if (pause && !paused) api.stop();
        paused = pause;
        if (!pause) api.update(dt, { breath, mode: ride ? 'ride' : 'walk',
          speed: ride ? 6 : run || t >= 30 ? 3.1 : 0, indoor: false, active, speaking });
        if (api.metrics.played !== played) {
          events.push({ t, ...api.metrics });
          played = api.metrics.played;
        }
        if (i < 759) next = ctx.suspend((i + 1) * .05);
        await ctx.resume();
      }
      const samples = (await render).getChannelData(0);
      function stats(a, b) {
        const block = samples.subarray(Math.round(a * rate), Math.round(b * rate));
        let peak = 0, power = 0;
        for (const v of block) { peak = Math.max(peak, Math.abs(v)); power += v * v; }
        return { peak, rms: Math.sqrt(power / block.length) };
      }
      const quiet = [[0, 2], [26, 30], [30.39, 31.38], [32.39, 33.38], [34.39, 35.38]];
      let pcm = '';
      if (save) {
        const encoded = new Uint8Array(Int16Array.from(samples, x => Math.round(32767 * x)).buffer);
        for (let k = 0; k < encoded.length; k += 24576)
          pcm += btoa(String.fromCharCode(...encoded.subarray(k, k + 24576)));
      }
      return { pcm, events, gates, duration: buffer.duration,
        ride: stats(4, 10), run: stats(12, 19), recovery: stats(19, 24),
        silence: quiet.map(([a,b]) => stats(a,b).peak), resumed: stats(36, 38) };
    }, { rate, base64: bank.toString('base64'), save: !!dir });
    await page.close();
    const { pcm, events, ...report } = data;
    if (dir) {
      const samples = Buffer.from(pcm, 'base64');
      const header = Buffer.from(bank.subarray(0, 44));
      header.writeUInt32LE(samples.length + 36, 4);
      header.writeUInt32LE(rate, 24);
      header.writeUInt32LE(rate * 2, 28);
      header.writeUInt32LE(samples.length, 40);
      fs.writeFileSync(path.join(dir, 'breath-' + rate + '.wav'), Buffer.concat([header, samples]));
      fs.writeFileSync(path.join(dir, 'events-' + rate + '.json'), JSON.stringify(events, null, 2));
    }
    console.log(JSON.stringify({ rate, events: events.length, ...report }));
    assert.ok(Math.abs(report.duration - 7.260) < .0001);
    assert.deepEqual(report.gates, [true, true, true]);
    assert.ok(report.silence.every(peak => peak === 0));
    assert.ok(report.run.rms > report.ride.rms && report.ride.rms > report.recovery.rms);
    assert.ok(report.run.peak < .2 && report.ride.rms > .002 && report.recovery.rms > .0005);
    assert.ok(report.resumed.rms > .002);
    for (const type of ['inhale', 'exhale']) {
      const takes = events.filter(e => e.lastType === type);
      assert.ok(new Set(takes.map(e => e.lastVariant)).size >= 4);
      for (const [i, e] of takes.entries()) {
        assert.equal(e.lastPhase < .425, type === 'inhale');
        assert.ok(!e.speaking && e.effort > .155);
        assert.notEqual(takes[i - 1]?.lastVariant, e.lastVariant);
        assert.notEqual(takes[i - 2]?.lastVariant, e.lastVariant);
      }
    }
  }
} finally {
  await browser.close();
}

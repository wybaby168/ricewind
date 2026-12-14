// Phase follows the same chest motion as the face rig. No audio timer, looping
// source or second breathing oscillator continues through pauses or a greeting.
(function () {
  'use strict';
  // Seconds, so decodeAudioData can resample the bank to the device's clock.
  // In each row the softer, longer takes come first.
  const IN = [0, .700, 1.240, 1.790, 2.300, 2.730, 3.100, 3.425];
  const OUT = [3.425, 4.025, 4.575, 5.210, 5.810, 6.330, 6.840, 7.260];
  const CHEST_FULL = .425; // meshy-character.js, breathe()
  const sat = x => Math.max(0, Math.min(1, x));

  window.createHinakoBreath = function ({ ctx, output, buffer }) {
    const metrics = {
      played: 0, inhales: 0, exhales: 0, active: false, speaking: false,
      phase: 0, effort: 0, bpm: 0, lastType: '', lastVariant: -1,
      lastPhase: 0, lastGain: 0, lastRate: 0
    };
    const recentIn = [], recentOut = [];
    let playing = null, half = null, consumed = false, onset = 0, depth = 1;

    function stop() {
      consumed = true;
      if (!playing) return;
      const { source, gain } = playing, t = ctx.currentTime;
      playing = null;
      metrics.active = false;
      // Also works when called between frames by blur, mute or pause.
      gain.gain.setValueAtTime(gain.gain.value, t);
      gain.gain.linearRampToValueAtTime(0, t + .018);
      source.stop(t + .020);
    }

    function play(inhale, e, p, bpm, level) {
      const offsets = inhale ? IN : OUT, recent = inhale ? recentIn : recentOut;
      const lo = Math.round(2 * sat((e - .32) / .60));
      const choices = [lo, lo + 1, lo + 2, lo + 3, lo + 4].filter(i => !recent.includes(i));
      const i = choices[Math.floor(Math.random() * choices.length)];
      recent.unshift(i);
      if (recent.length > 2) recent.pop();

      const length = offsets[i + 1] - offsets[i];
      const available = ((inhale ? CHEST_FULL : 1) - p) * 60 / bpm;
      // A small drift in delivery. Trim a tail on sudden acceleration rather
      // than speeding up the recorded voice beyond its natural range.
      const rate = Math.min(1.045, Math.max(length / available, .927 + .096 * Math.random()));
      const volume = level * depth * (.95 + .10 * Math.random()) * (inhale ? .31 + .075 * e : 1);
      const source = ctx.createBufferSource(), gain = ctx.createGain();
      source.buffer = buffer;
      source.playbackRate.value = rate;
      gain.gain.value = volume;
      source.connect(gain);
      gain.connect(output);
      playing = { source, gain };
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        if (playing?.source === source) {
          playing = null;
          metrics.active = false;
        }
      };
      source.start(ctx.currentTime, offsets[i], length);
      metrics.active = true;
      metrics.played++;
      if (inhale) metrics.inhales++;
      else metrics.exhales++;
      metrics.lastType = inhale ? 'inhale' : 'exhale';
      metrics.lastVariant = i;
      metrics.lastPhase = p;
      metrics.lastGain = volume;
      metrics.lastRate = rate;
    }

    function update(dt, { breath, mode, speed = 0, indoor, speaking = false, active = true }) {
      metrics.speaking = !!speaking;
      if (!active || !breath || !buffer || !Number.isFinite(breath.phase)) {
        stop();
        return;
      }
      const p = metrics.phase = breath.phase;
      const e = metrics.effort = sat(breath.effort || 0);
      const bpm = metrics.bpm = breath.bpm || 60 / 4.7;
      const inhale = p < CHEST_FULL;
      if (half !== inhale) {
        stop();
        half = inhale;
        consumed = false;
        // Carry a deeper or shallower intake into its matching release.
        if (inhale) depth = .81 + .30 * Math.random();
        onset = (inhale ? .035 + .055 * (1 - e) : .429 + .026 * (1 - e)) + Math.random() * .052;
      }
      if (speaking) {
        stop();
        return;
      }
      if (consumed || !(dt > 0) || p < onset) return;
      // Never replay a missed breath on resume. A walk normally stays at
      // effort <= .11. Recovery after braking still uses the rider's effort.
      if (p > (inhale ? .205 : .625)) {
        consumed = true;
        return;
      }
      if (e <= .155) return;
      const exertion = (e - .155) / .845;
      const motion = mode === 'ride' ? .93 + .13 * sat(Math.abs(speed) / 8) : 1;
      const level = (.08 + .405 * exertion) * sat(exertion * 4) * motion * (indoor ? .86 : 1);
      consumed = true;
      play(inhale, e, p, bpm, level);
    }

    return { update, stop, metrics };
  };
})();

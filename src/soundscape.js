/* Ricewind V6 — material footsteps and a quiet, positional rural soundscape.
 * All sound buffers are made once, cached per AudioContext and reused. This file
 * never creates/resumes an AudioContext: the game's explicit start gesture owns it.
 */
(function () {
  'use strict';
  const BANKS = new WeakMap();
  const TAU = Math.PI * 2, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const number = (x, fallback = 0) => Number.isFinite(x) ? x : fallback;
  function random(seed) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
  const SURFACES = {
    gravel: { duration: .34, body: 94, resonance: .16, grit: .70, brightness: .76, heel: .011, toe: .104 },
    soil:   { duration: .31, body: 84, resonance: .14, grit: .35, brightness: .27, heel: .018, toe: .115 },
    mud:    { duration: .43, body: 66, resonance: .18, grit: .30, brightness: .14, heel: .023, toe: .145 },
    grass:  { duration: .42, body: 79, resonance: .10, grit: .56, brightness: .58, heel: .021, toe: .125 },
    stone:  { duration: .29, body: 141, resonance: .30, grit: .34, brightness: .92, heel: .006, toe: .092 },
    wood:   { duration: .39, body: 113, resonance: .52, grit: .16, brightness: .38, heel: .009, toe: .106 },
    tatami: { duration: .30, body: 76, resonance: .11, grit: .22, brightness: .24, heel: .024, toe: .120 },
    water:  { duration: .58, body: 91, resonance: .05, grit: .48, brightness: .80, heel: .019, toe: .140 }
  };
  function surfaceName(name) {
    if (name === 'road' || name === 'path' || name === 'gravel') return 'gravel';
    if (name === 'bridge' || name === 'boardwalk') return 'wood';
    if (name === 'dirt' || name === 'earth' || name === 'soil') return 'soil';
    return SURFACES[name] ? name : 'grass';
  }
  function envelope(t, attack, decay) { return t > 0 ? (1 - Math.exp(-t / attack)) * Math.exp(-t / decay) : 0; }
  function normalize(samples, peak = .76) {
    let max = 0, mean = 0;
    for (let i = 0; i < samples.length; i++) { max = Math.max(max, Math.abs(samples[i])); mean += samples[i]; }
    mean /= samples.length; const gain = peak / Math.max(.001, max + Math.abs(mean));
    for (let i = 0; i < samples.length; i++) samples[i] = (samples[i] - mean) * gain;
  }
  function createBank(ctx) {
    const sr = 22050, bank = { steps: {}, crickets: [], loops: {}, count: 0, bytes: 0, sampleRate: sr };
    function buffer(channels, seconds) { const b = ctx.createBuffer(channels, Math.ceil(seconds * sr), sr); bank.count++; bank.bytes += channels * b.length * 4; return b; }
    let materialIndex = 0;
    for (const [name, cfg] of Object.entries(SURFACES)) {
      bank.steps[name] = [];
      for (let variant = 0; variant < 4; variant++) {
        const rand = random(81071 + materialIndex * 7919 + variant * 1237), b = buffer(1, cfg.duration + variant * .011), d = b.getChannelData(0);
        let low = 0, middle = 0, grain = 0, low2 = 0, bubblePhase = 0;
        const pitch = .94 + variant * .039, tone = cfg.body * pitch;
        for (let i = 0; i < d.length; i++) {
          const t = i / sr, n = rand() * 2 - 1;
          low += (n - low) * .055; middle += (n - middle) * (.14 + cfg.brightness * .36); low2 += (n - low2) * .013;
          if (rand() < .004 + cfg.grit * .008) grain += (rand() * 2 - 1) * cfg.grit; grain *= .71;
          // Vary the roll and the mass of each landing independently of
          // foot-contact timing. A short toe scuff leaves space for the breath.
          const heel = envelope(t, cfg.heel * (.91 + variant * .072), name === 'wood' ? .068 : .042);
          const toe = envelope(t - cfg.toe * (.77 + variant * .115), .012, .047) * (.38 + variant * .105);
          const impact = Math.sin(TAU * tone * t) * heel + .23 * Math.sin(TAU * tone * 2.47 * t) * heel * Math.exp(-t * 9);
          const grit = (middle - low * .65 + grain) * (heel + toe * .57);
          let v = impact * cfg.resonance + low * (heel + toe * .6) * .95 + grit * cfg.grit;
          if (name === 'wood') v += (Math.sin(TAU * 184 * pitch * t) * .19 + Math.sin(TAU * 317 * pitch * t) * .07) * envelope(t, .003, .062);
          if (name === 'stone') v += (n - middle) * envelope(t, .001, .012) * .14;
          if (name === 'grass' || name === 'tatami') v += (n - middle) * envelope(t - .025, .018, name === 'grass' ? .095 : .050) * (name === 'grass' ? .085 : .033);
          if (name === 'mud') {
            bubblePhase += TAU * (110 + 230 * Math.exp(-Math.max(0, t - .08) * 20)) / sr;
            v += (low2 * 1.7 + Math.sin(bubblePhase) * .035) * envelope(t - .09, .014, .082);
          }
          if (name === 'water') {
            const splash = envelope(t - .009, .008, .068) + envelope(t - .128, .019, .098) * .75;
            v += (n - low) * splash * .16 + middle * envelope(t - .19, .025, .10) * .11;
          }
          // A shoe lands heel first and rolls onto its forefoot; the pair is one
          // contact sound, rather than two machine-gun-like identical clicks.
          const edge = Math.min(1, i / (sr * .003), (d.length - 1 - i) / (sr * .014)); d[i] = v * Math.max(0, edge);
        }
        normalize(d, name === 'tatami' ? .49 : .76); bank.steps[name].push(b);
      }
      materialIndex++;
    }
    for (let k = 0; k < 6; k++) {
      const duration = .31 + k * .074, b = buffer(1, duration), d = b.getChannelData(0), rand = random(7433 + k * 2161);
      const frequency = 4270 + k * 169, pulseGap = .052 + k * .006, pulseCount = 3 + k % 3;
      let phase = 0, filtered = 0;
      for (let i = 0; i < d.length; i++) {
        const t = i / sr, call = Math.floor(t / pulseGap), within = t % pulseGap, env = call < pulseCount ? Math.pow(Math.max(0, Math.sin(Math.PI * within / (pulseGap * .68))), 2) * (within < pulseGap * .68 ? 1 : 0) : 0;
        phase += TAU * (frequency + Math.sin(t * 23 + k) * 24) / sr; filtered += ((rand() * 2 - 1) - filtered) * .68;
        d[i] = (Math.sin(phase) * .82 + Math.sin(phase * 1.997) * .08 + filtered * .10) * env * (.72 + .28 * Math.sin(Math.PI * t / duration));
      }
      normalize(d, .47); bank.crickets.push(b);
    }
    function loop(kind, seconds, seed) {
      const b = buffer(2, seconds), count = b.length, overlap = Math.floor(sr * .13);
      for (let channel = 0; channel < 2; channel++) {
        const rand = random(seed + channel * 9109), raw = new Float32Array(count + overlap), d = b.getChannelData(channel);
        let low = 0, mid = 0, slow = 0, bubble = 0, bubblePhase = 0, bubbleFreq = 300, phase = 0;
        for (let i = 0; i < raw.length; i++) {
          const t = i / sr, n = rand() * 2 - 1; low += (n - low) * .023; mid += (n - mid) * .24; slow += (n - slow) * .0015;
          const gust = .68 + .17 * Math.sin(t * 1.41 + channel * 1.3) + .13 * Math.sin(t * .63 + seed);
          if (kind === 'leaves') raw[i] = (mid - low * .65) * gust * (.65 + .35 * Math.pow(Math.sin(t * 7.1 + channel), 2)) + (n - mid) * .055;
          else if (kind === 'water') {
            if (rand() < .0018) { bubble = .10 + rand() * .27; bubbleFreq = 240 + rand() * 1050; bubblePhase = rand() * TAU; }
            bubble *= .9983; bubbleFreq *= .99968; bubblePhase += TAU * bubbleFreq / sr;
            raw[i] = ((mid - low * .46) * .7 + (n - mid) * .12) * gust + Math.sin(bubblePhase) * bubble * .11 + slow * .25;
          } else {
            phase += TAU * (3320 + Math.sin(t * 2.3) * 63 + channel * 113) / sr;
            const calls = .20 + .80 * Math.pow(.5 + .5 * Math.sin(t * .76 + channel * 1.8), 2);
            raw[i] = (Math.sin(phase) * .10 + (n - mid) * .13) * (.30 + .70 * Math.pow(.5 + .5 * Math.sin(t * 72), 2)) * calls;
          }
        }
        // Circular overlap-add joins natural successive noise samples at the
        // loop seam. No fade-to-silence dip and no abrupt periodic click.
        for (let i = 0; i < count; i++) { const blend = i < overlap ? .5 - .5 * Math.cos(Math.PI * i / overlap) : 1; d[i] = raw[i] * blend + (i < overlap ? raw[count + i] * (1 - blend) : 0); }
        normalize(d, kind === 'cicadas' ? .35 : .61);
      }
      return b;
    }
    bank.loops.leaves = loop('leaves', 7.17, 50413);
    bank.loops.water = loop('water', 8.39, 81977);
    bank.loops.cicadas = loop('cicadas', 9.23, 26903);
    return bank;
  }

  window.createRicewindSoundscape = function ({ ctx, output }) {
    if (!ctx || !output) throw new Error('Ricewind soundscape requires the game AudioContext and master output.');
    let bank = BANKS.get(ctx), createdBank = false; if (!bank) { bank = createBank(ctx); BANKS.set(ctx, bank); createdBank = true; }
    const rand = random(903115), bus = ctx.createGain(); bus.gain.value = 1; bus.connect(output);
    const footBus = ctx.createGain(), ambienceBus = ctx.createGain(); footBus.gain.value = .36; ambienceBus.gain.value = 1; footBus.connect(bus); ambienceBus.connect(bus);
    const loops = {}, voices = [], contactState = new Map(), variants = Object.create(null);
    let enabled = true, paused = false, disposed = false, lastSerial = null, lastPhase = null, lastMode = '', nextInsect = ctx.currentTime + 1.8, nextMix = 0, lastStepAt = -100;
    const metrics = { bufferCount: bank.count, bufferBytes: bank.bytes, sampleRate: bank.sampleRate, createdBank, loopSources: 3, voiceCapacity: 8, activeVoices: 0, peakVoices: 0, footstepsPlayed: 0, insectCalls: 0, droppedVoices: 0, lastSurface: null, lastFootstepSide: 0, enabled: true, paused: false, disposed: false, levels: { leaves: 0, water: 0, cicadas: 0, insects: 0 }, surfaceCounts: {} };
    function panNode() { const p = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain(); return p; }
    for (const name of Object.keys(bank.loops)) {
      const source = ctx.createBufferSource(), gain = ctx.createGain(), pan = panNode();
      source.buffer = bank.loops[name]; source.loop = true; gain.gain.value = 0; source.connect(gain); gain.connect(pan); pan.connect(ambienceBus); source.start(0, rand() * source.buffer.duration);
      loops[name] = { source, gain, pan, value: 0, panValue: 0 };
    }
    for (let i = 0; i < 8; i++) { const gain = ctx.createGain(), pan = panNode(); gain.connect(pan); pan.connect(i < 4 ? footBus : ambienceBus); voices.push({ gain, pan, source: null, busyUntil: -1, generation: 0 }); }
    function recount() { let count = 0; for (const v of voices) if (v.source) count++; metrics.activeVoices = count; metrics.peakVoices = Math.max(metrics.peakVoices, count); }
    function stopVoice(v) { if (!v.source) return; const source = v.source; v.source = null; v.busyUntil = -1; v.generation++; source.onended = null; try { source.stop(); } catch (_) {} source.disconnect(); }
    function play(buffer, volume, pan, rate, foot) {
      if (disposed || !enabled || paused || ctx.state === 'suspended') return false;
      const now = ctx.currentTime; let slot = null, oldest = Infinity;
      for (let i = foot ? 0 : 4; i < (foot ? 4 : 8); i++) { const v = voices[i]; if (!v.source || v.busyUntil <= now) { slot = v; break; } if (v.busyUntil < oldest) { oldest = v.busyUntil; slot = v; } }
      if (!slot) return false;
      if (slot.source) { if (slot.busyUntil > now) metrics.droppedVoices++; stopVoice(slot); }
      const source = ctx.createBufferSource(), generation = ++slot.generation; source.buffer = buffer; source.playbackRate.value = rate;
      slot.gain.gain.cancelScheduledValues(now); slot.gain.gain.setValueAtTime(Math.max(0, volume), now); if (slot.pan.pan) slot.pan.pan.setValueAtTime(clamp(pan, -.88, .88), now);
      source.connect(slot.gain); slot.source = source; slot.busyUntil = now + buffer.duration / rate + .005;
      source.onended = () => { source.disconnect(); if (slot.generation === generation) { slot.source = null; slot.busyUntil = -1; recount(); } };
      source.start(now + .003); source.stop(slot.busyUntil + .010); recount(); return true;
    }
    function footstep(state, side) {
      const now = ctx.currentTime, speed = Math.abs(number(state.speed));
      if (state.mode !== 'walk' || speed < .12 || state.grounded === false || number(state.walkBlend, 1) < .35 || now - lastStepAt < .115) return;
      const surface = surfaceName(state.surface), previous = variants[surface] ?? -1; let variant = Math.floor(rand() * 3); if (variant >= previous) variant++; variant %= 4; variants[surface] = variant;
      const volume = (.82 + rand() * .30) * (.36 + Math.sqrt(clamp(speed, 0, 3.5)) * .10) * (surface === 'tatami' ? .66 : surface === 'stone' ? .86 : 1);
      if (play(bank.steps[surface][variant], volume, number(side) * .085, .905 + rand() * .127, true)) { lastStepAt = now; metrics.footstepsPlayed++; metrics.lastSurface = surface; metrics.lastFootstepSide = number(side); metrics.surfaceCounts[surface] = (metrics.surfaceCounts[surface] || 0) + 1; }
    }
    function updateContacts(dt, state) {
      const moving = state.mode === 'walk' && Math.abs(number(state.speed)) >= .12 && state.grounded !== false && !state.paused && enabled;
      const serial = state.footstepSerial;
      if (Number.isFinite(serial)) {
        if (lastSerial !== null && serial > lastSerial && serial - lastSerial <= 4 && moving && dt > 0 && state.mode === lastMode) footstep(state, state.lastFootstepSide);
        lastSerial = serial;
      } else if (Array.isArray(state.footContacts)) {
        for (const contact of state.footContacts) { const ground = !!contact.grounded, before = contactState.get(contact.side); if (before === false && ground && moving && dt > 0 && state.mode === lastMode) footstep(state, contact.side); contactState.set(contact.side, ground); }
      } else if (Number.isFinite(state.walkPhase)) {
        const phase = ((state.walkPhase % 1) + 1) % 1;
        if (lastPhase !== null && moving && dt > 0 && state.mode === lastMode) { const advance = (phase - lastPhase + 1) % 1; if (advance < .24 && (Math.floor(phase * 2) !== Math.floor(lastPhase * 2))) footstep(state, phase < .5 ? -1 : 1); }
        lastPhase = phase;
      }
      if (state.mode !== lastMode) { contactState.clear(); lastPhase = Number.isFinite(state.walkPhase) ? ((state.walkPhase % 1) + 1) % 1 : null; }
      lastMode = state.mode;
    }
    function setMix(layer, value, pan, time) {
      if (Math.abs(value - layer.value) > .00035) { layer.gain.gain.setTargetAtTime(value, time, .30); layer.value = value; }
      if (layer.pan.pan && Math.abs(pan - layer.panValue) > .025) { layer.pan.pan.setTargetAtTime(pan, time, .40); layer.panValue = pan; }
    }
    function stopTransientVoices() { for (const v of voices) stopVoice(v); recount(); }
    function setEnabled(value) { enabled = !!value; metrics.enabled = enabled; if (disposed) return; bus.gain.setTargetAtTime(enabled && !paused ? 1 : 0, ctx.currentTime, .035); if (!enabled) { stopTransientVoices(); nextInsect = ctx.currentTime + 1.2; } }
    function update(dt, state = {}) {
      if (disposed) return; const now = ctx.currentTime, nextPaused = !!state.paused;
      if (nextPaused !== paused) { paused = nextPaused; metrics.paused = paused; bus.gain.setTargetAtTime(enabled && !paused ? 1 : 0, now, .035); if (paused) stopTransientVoices(); else nextInsect = now + 1.2; }
      updateContacts(number(dt), state);
      if (now < nextMix) return; nextMix = now + .05;
      const indoor = !!state.indoor, shelter = indoor ? .075 : 1, night = clamp(number(state.night), 0, 1), wet = clamp(number(state.wetness), 0, 1), wind = clamp(number(state.wind, 2.4), 0, 12), speed = Math.abs(number(state.speed));
      const vegetation = clamp(number(state.vegetation, ['grass', 'soil', 'mud'].includes(state.surface) ? 1 : .48), 0, 1), distance = Math.max(0, number(state.waterDistance, 1000));
      const water = Math.pow(Math.max(0, 1 - distance / 28), 2) * .22 * clamp(number(state.waterStrength, 1), 0, 1) * (indoor ? .13 : 1), leaves = (.018 + wind * .016 + (state.mode === 'walk' && state.surface === 'grass' ? Math.min(speed, 3) * .023 : 0)) * vegetation * shelter * (1 - wet * .23);
      const insectActivity = (1 - wet * .90) * (1 - clamp((wind - 4) / 9, 0, .75)) * shelter * (.55 + vegetation * .45), cicadas = (1 - night) * insectActivity * .055, crickets = (.16 + night * .84) * insectActivity;
      const pan = clamp(number(state.waterPan), -.8, .8), leavesPan = Math.sin(number(state.windDirection) - number(state.heading)) * .24;
      setMix(loops.leaves, leaves, leavesPan, now); setMix(loops.water, water, pan, now); setMix(loops.cicadas, cicadas, 0, now);
      metrics.levels.leaves = leaves; metrics.levels.water = water; metrics.levels.cicadas = cicadas; metrics.levels.insects = crickets;
      if (enabled && !paused && !indoor && dt > 0 && crickets > .07 && now >= nextInsect) {
        nextInsect = now + (1.7 + rand() * 3.7) / Math.max(.32, crickets);
        const variant = Math.floor(rand() * bank.crickets.length);
        if (play(bank.crickets[variant], (.070 + rand() * .055) * crickets, (rand() * 2 - 1) * .78, .97 + rand() * .065, false)) metrics.insectCalls++;
      } else if (!enabled || paused || indoor) nextInsect = now + 1.1;
      // Browsers normally deliver onended promptly. Reclaiming overdue one-shots
      // also bounds node lifetime when background-tab event delivery is delayed.
      for (const v of voices) if (v.source && now > v.busyUntil + .03) stopVoice(v); recount();
    }
    function dispose() {
      if (disposed) return; disposed = true; metrics.disposed = true; stopTransientVoices();
      for (const layer of Object.values(loops)) { try { layer.source.stop(); } catch (_) {} layer.source.disconnect(); layer.gain.disconnect(); layer.pan.disconnect(); }
      for (const v of voices) { v.gain.disconnect(); v.pan.disconnect(); }
      footBus.disconnect(); ambienceBus.disconnect(); bus.disconnect(); metrics.loopSources = 0;
    }
    return { update, setEnabled, dispose, metrics };
  };
})();

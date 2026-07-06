/* synthwave-pad v1.1.0 */
/* Synthwave Pad — a playable Web Audio synth with a live visualizer.
   No samples, no libraries: every sound is generated in real time. */

let ctx;                       // AudioContext (created on first interaction)
let master, analyser, filter, dryGain, wetGain, convolver;
let delayNode, feedbackGain, delayMixGain;   // tempo-synced echo
let bpm = 115;
let octave = 4;
const active = new Map();      // note name -> { osc, gain }

const NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

// computer-keyboard -> semitone offset from C of the current octave
const KEYS = {
  a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6,
  g: 7, y: 8, h: 9, u: 10, j: 11, k: 12, o: 13, l: 14, p: 15,
};

const ui = {
  wave: document.getElementById("wave"),
  vol: document.getElementById("vol"),
  volVal: document.getElementById("volVal"),
  reverb: document.getElementById("reverb"),
  reverbVal: document.getElementById("reverbVal"),
  cutoff: document.getElementById("cutoff"),
  cutoffVal: document.getElementById("cutoffVal"),
  tempo: document.getElementById("tempo"),
  tempoVal: document.getElementById("tempoVal"),
  delay: document.getElementById("delay"),
  delayMix: document.getElementById("delayMix"),
  delayVal: document.getElementById("delayVal"),
  arp: document.getElementById("arp"),
  noteLabels: document.getElementById("noteLabels"),
  piano: document.getElementById("piano"),
  vuFill: document.getElementById("vuFill"),
};

/* ---------------- audio graph ---------------- */
function initAudio() {
  if (ctx) return;
  ctx = new (window.AudioContext || window.webkitAudioContext)();

  master = ctx.createGain();
  master.gain.value = (+ui.vol.value) / 100;

  filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = +ui.cutoff.value;

  analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;

  dryGain = ctx.createGain();
  wetGain = ctx.createGain();
  convolver = ctx.createConvolver();
  convolver.buffer = makeImpulse(2.2, 2.5);

  // tempo-synced feedback delay (echo)
  delayNode = ctx.createDelay(2.0);
  feedbackGain = ctx.createGain();
  feedbackGain.gain.value = 0.38;
  delayMixGain = ctx.createGain();
  delayMixGain.gain.value = 0;              // starts off until enabled

  // voices -> filter -> [dry + wet(reverb) + echo] -> master -> analyser -> out
  filter.connect(dryGain);
  filter.connect(convolver);
  convolver.connect(wetGain);
  dryGain.connect(master);
  wetGain.connect(master);

  filter.connect(delayNode);
  delayNode.connect(feedbackGain);
  feedbackGain.connect(delayNode);          // feedback loop
  delayNode.connect(delayMixGain);
  delayMixGain.connect(master);

  master.connect(analyser);
  analyser.connect(ctx.destination);

  setReverb(+ui.reverb.value);
  setTempo(bpm);
  setDelay(ui.delay.checked, +ui.delayMix.value);
}

// generate a simple decaying-noise impulse response for reverb
function makeImpulse(duration, decay) {
  const rate = (ctx.sampleRate) || 44100;
  const len = rate * duration;
  const buf = ctx.createBuffer(2, len, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
  }
  return buf;
}

function setReverb(pct) {
  const w = pct / 100;
  if (wetGain) wetGain.gain.value = w * 0.9;
  if (dryGain) dryGain.gain.value = 1 - w * 0.4;
}

function setVolume(pct) {
  if (master) master.gain.value = pct / 100;
}

// tempo drives both the echo time (a dotted-eighth) and the arpeggiator rate
function beatSeconds() { return 60 / bpm; }
function arpInterval() { return (beatSeconds() / 4) * 1000; }  // 16th notes

function setTempo(newBpm) {
  bpm = newBpm;
  if (delayNode) {
    const t = beatSeconds() * 0.75;         // dotted eighth = classic synthwave echo
    delayNode.delayTime.setTargetAtTime(t, ctx.currentTime, 0.05);
  }
  if (arpTimer) restartArp();               // reschedule at the new rate
}

function setDelay(on, mixPct) {
  if (!delayMixGain) return;
  const now = ctx.currentTime;
  const target = on ? (mixPct / 100) * 0.6 : 0;
  delayMixGain.gain.setTargetAtTime(target, now, 0.03);
}

/* ---------------- notes ---------------- */
function freq(semitoneFromA4) {
  return 440 * Math.pow(2, semitoneFromA4 / 12);
}
// note id like "C4" -> frequency
function noteFreq(noteIndex, oct) {
  // A4 = index 9 in octave 4
  const semis = (oct - 4) * 12 + (noteIndex - 9);
  return freq(semis);
}

function noteOn(id, noteIndex, oct) {
  initAudio();
  if (ctx.state === "suspended") ctx.resume();
  if (active.has(id)) return;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = ui.wave.value;
  osc.frequency.value = noteFreq(noteIndex, oct);

  const now = ctx.currentTime;
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(0.28, now + 0.012);   // attack
  gain.gain.linearRampToValueAtTime(0.2, now + 0.15);     // decay -> sustain

  osc.connect(gain);
  gain.connect(filter);
  osc.start();

  active.set(id, { osc, gain });
  highlight(id, true);
}

function noteOff(id) {
  const v = active.get(id);
  if (!v) return;
  const now = ctx.currentTime;
  v.gain.gain.cancelScheduledValues(now);
  v.gain.gain.setValueAtTime(v.gain.gain.value, now);
  v.gain.gain.linearRampToValueAtTime(0, now + 0.18);     // release
  v.osc.stop(now + 0.2);
  active.delete(id);
  highlight(id, false);
}

function highlight(id, on) {
  const el = document.querySelector(`[data-id="${id}"]`);
  if (el) el.classList.toggle("active", on);
}

/* ---------------- arpeggiator ---------------- */
let arpTimer = null;
let arpPool = [];
function maybeArp(noteIndex, oct, on) {
  // when arp is enabled, holding keys feeds a pool that's played in sequence
  const f = noteFreq(noteIndex, oct);
  if (on) arpPool.push(f);
  else arpPool = arpPool.filter((x) => x !== f);
}
let arpStep = 0;
function startArp() {
  arpTimer = setInterval(() => {
    if (!arpPool.length || !ctx) return;
    const f = arpPool[arpStep % arpPool.length]; arpStep++;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = ui.wave.value;
    osc.frequency.value = f;
    const now = ctx.currentTime;
    g.gain.setValueAtTime(0.25, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g); g.connect(filter);
    osc.start(); osc.stop(now + 0.2);
  }, arpInterval());
}
// reschedule the arp loop when the tempo changes (keeps the note pool intact)
function restartArp() {
  clearInterval(arpTimer);
  arpTimer = null;
  startArp();
}
function stopArp() { clearInterval(arpTimer); arpTimer = null; arpPool = []; arpStep = 0; }

/* ---------------- build piano UI ---------------- */
function buildPiano() {
  ui.piano.innerHTML = "";
  const labels = ["A", "W", "S", "E", "D", "F", "T", "G", "Y", "H", "U", "J", "K"];
  let li = 0;
  for (let n = 0; n <= 12; n++) {
    const noteIndex = n % 12;
    const oct = octave + Math.floor(n / 12);
    const isBlack = NOTES[noteIndex].includes("#");
    const key = document.createElement("div");
    key.className = "key" + (isBlack ? " black" : "");
    const id = NOTES[noteIndex] + oct;
    key.dataset.id = id;
    key.dataset.note = noteIndex;
    key.dataset.oct = oct;

    const noteEl = document.createElement("span");
    noteEl.className = "note-name";
    noteEl.textContent = id;              // e.g. "C4", "F#4"
    key.appendChild(noteEl);

    const keyEl = document.createElement("span");
    keyEl.className = "key-label";
    keyEl.textContent = labels[li++] || "";
    key.appendChild(keyEl);

    key.addEventListener("mousedown", (e) => {
      e.preventDefault();
      press(id, noteIndex, oct);
    });
    key.addEventListener("mouseup", () => release(id, noteIndex, oct));
    key.addEventListener("mouseleave", () => release(id, noteIndex, oct));
    ui.piano.appendChild(key);
  }
  // keep note-name visibility in sync after octave rebuilds
  ui.piano.classList.toggle("show-notes", ui.noteLabels.checked);
}

function press(id, noteIndex, oct) {
  if (ui.arp.checked) { maybeArp(noteIndex, oct, true); highlight(id, true); }
  else noteOn(id, noteIndex, oct);
}
function release(id, noteIndex, oct) {
  if (ui.arp.checked) { maybeArp(noteIndex, oct, false); highlight(id, false); }
  else noteOff(id);
}

/* ---------------- keyboard ---------------- */
const held = new Set();
window.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (k === "z") { octave = Math.max(1, octave - 1); buildPiano(); return; }
  if (k === "x") { octave = Math.min(7, octave + 1); buildPiano(); return; }
  if (!(k in KEYS) || held.has(k)) return;
  held.add(k);
  const off = KEYS[k];
  const noteIndex = (off % 12);
  const oct = octave + Math.floor(off / 12);
  const id = NOTES[noteIndex] + oct;
  press(id, noteIndex, oct);
});
window.addEventListener("keyup", (e) => {
  const k = e.key.toLowerCase();
  if (!(k in KEYS)) return;
  held.delete(k);
  const off = KEYS[k];
  const noteIndex = (off % 12);
  const oct = octave + Math.floor(off / 12);
  const id = NOTES[noteIndex] + oct;
  release(id, noteIndex, oct);
});

/* ---------------- controls ---------------- */
ui.wave.addEventListener("change", () => {
  for (const v of active.values()) v.osc.type = ui.wave.value;
});
ui.cutoff.addEventListener("input", () => {
  ui.cutoffVal.textContent = ui.cutoff.value;
  if (filter) filter.frequency.value = +ui.cutoff.value;
});
ui.reverb.addEventListener("input", () => {
  ui.reverbVal.textContent = ui.reverb.value + "%";
  setReverb(+ui.reverb.value);
});
ui.vol.addEventListener("input", () => {
  ui.volVal.textContent = ui.vol.value + "%";
  setVolume(+ui.vol.value);
});
ui.tempo.addEventListener("input", () => {
  ui.tempoVal.textContent = ui.tempo.value + " BPM";
  setTempo(+ui.tempo.value);
});
ui.delay.addEventListener("change", () => {
  initAudio();
  setDelay(ui.delay.checked, +ui.delayMix.value);
});
ui.delayMix.addEventListener("input", () => {
  ui.delayVal.textContent = ui.delayMix.value + "%";
  if (ui.delay.checked) setDelay(true, +ui.delayMix.value);
});
ui.noteLabels.addEventListener("change", () => {
  ui.piano.classList.toggle("show-notes", ui.noteLabels.checked);
});
ui.arp.addEventListener("change", () => {
  if (ui.arp.checked) { initAudio(); startArp(); }
  else stopArp();
});

/* ---------------- visualizer ---------------- */
const viz = document.getElementById("viz");
const vctx = viz.getContext("2d");
let vuLevel = 0;

function drawViz() {
  requestAnimationFrame(drawViz);
  vctx.clearRect(0, 0, viz.width, viz.height);

  if (!analyser) {
    // idle baseline
    vctx.strokeStyle = "rgba(255,99,198,0.5)";
    vctx.beginPath();
    vctx.moveTo(0, viz.height / 2);
    vctx.lineTo(viz.width, viz.height / 2);
    vctx.stroke();
    vuLevel *= 0.85;
    if (ui.vuFill) ui.vuFill.style.height = (vuLevel * 100).toFixed(1) + "%";
    return;
  }

  const buf = new Uint8Array(analyser.fftSize);
  analyser.getByteTimeDomainData(buf);

  // VU / level meter — RMS of the time-domain signal
  let sum = 0;
  for (let i = 0; i < buf.length; i++) {
    const s = buf[i] / 128 - 1;
    sum += s * s;
  }
  const rms = Math.sqrt(sum / buf.length);
  const level = Math.min(1, rms * 2.2);          // scale for a livelier meter
  vuLevel += (level - vuLevel) * 0.35;           // smooth the needle
  if (ui.vuFill) ui.vuFill.style.height = (vuLevel * 100).toFixed(1) + "%";

  // glowing oscilloscope
  vctx.lineWidth = 3;
  const grad = vctx.createLinearGradient(0, 0, viz.width, 0);
  grad.addColorStop(0, "#7ef9ff");
  grad.addColorStop(0.5, "#ff63c6");
  grad.addColorStop(1, "#ffe35b");
  vctx.strokeStyle = grad;
  vctx.shadowBlur = 16;
  vctx.shadowColor = "#ff63c6";

  vctx.beginPath();
  const slice = viz.width / buf.length;
  for (let i = 0; i < buf.length; i++) {
    const v = buf[i] / 128 - 1;          // -1..1
    const y = viz.height / 2 + v * viz.height * 0.42;
    const x = i * slice;
    i === 0 ? vctx.moveTo(x, y) : vctx.lineTo(x, y);
  }
  vctx.stroke();
  vctx.shadowBlur = 0;
}

/* ---------------- go ---------------- */
buildPiano();
drawViz();
// kick the context awake on first click anywhere
window.addEventListener("pointerdown", initAudio, { once: true });

/* Synthwave Pad — a playable Web Audio synth with a live visualizer.
   No samples, no libraries: every sound is generated in real time. */

let ctx;                       // AudioContext (created on first interaction)
let master, analyser, filter, dryGain, wetGain, convolver;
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
  reverb: document.getElementById("reverb"),
  reverbVal: document.getElementById("reverbVal"),
  cutoff: document.getElementById("cutoff"),
  cutoffVal: document.getElementById("cutoffVal"),
  arp: document.getElementById("arp"),
  piano: document.getElementById("piano"),
};

/* ---------------- audio graph ---------------- */
function initAudio() {
  if (ctx) return;
  ctx = new (window.AudioContext || window.webkitAudioContext)();

  master = ctx.createGain();
  master.gain.value = 0.8;

  filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = +ui.cutoff.value;

  analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;

  dryGain = ctx.createGain();
  wetGain = ctx.createGain();
  convolver = ctx.createConvolver();
  convolver.buffer = makeImpulse(2.2, 2.5);

  // voices -> filter -> [dry + wet(reverb)] -> master -> analyser -> out
  filter.connect(dryGain);
  filter.connect(convolver);
  convolver.connect(wetGain);
  dryGain.connect(master);
  wetGain.connect(master);
  master.connect(analyser);
  analyser.connect(ctx.destination);

  setReverb(+ui.reverb.value);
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
function startArp() {
  let i = 0;
  arpTimer = setInterval(() => {
    if (!arpPool.length || !ctx) return;
    const f = arpPool[i % arpPool.length]; i++;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = ui.wave.value;
    osc.frequency.value = f;
    const now = ctx.currentTime;
    g.gain.setValueAtTime(0.25, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g); g.connect(filter);
    osc.start(); osc.stop(now + 0.2);
  }, 130);
}
function stopArp() { clearInterval(arpTimer); arpTimer = null; arpPool = []; }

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
    key.textContent = labels[li++] || "";

    key.addEventListener("mousedown", (e) => {
      e.preventDefault();
      press(id, noteIndex, oct);
    });
    key.addEventListener("mouseup", () => release(id, noteIndex, oct));
    key.addEventListener("mouseleave", () => release(id, noteIndex, oct));
    ui.piano.appendChild(key);
  }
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
ui.arp.addEventListener("change", () => {
  if (ui.arp.checked) { initAudio(); startArp(); }
  else stopArp();
});

/* ---------------- visualizer ---------------- */
const viz = document.getElementById("viz");
const vctx = viz.getContext("2d");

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
    return;
  }

  const buf = new Uint8Array(analyser.fftSize);
  analyser.getByteTimeDomainData(buf);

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

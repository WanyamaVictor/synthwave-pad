# 🎹 Synthwave Pad

A playable browser synthesizer with a retro 80s aesthetic and a live oscilloscope. Every sound is generated in real time with the **Web Audio API** — no samples, no libraries.

![tech](https://img.shields.io/badge/Web%20Audio-API-ff63c6) ![deps](https://img.shields.io/badge/dependencies-none-7ef9ff) ![license](https://img.shields.io/badge/license-MIT-yellow)

## ✨ Features
- **Playable** with your computer keyboard or by clicking the on-screen keys
- **4 waveforms** — saw, square, triangle, sine
- **Real-time effects** — convolution **reverb** (procedurally generated impulse) and a **low-pass filter** cutoff sweep
- **Arpeggiator** mode — hold keys to build chords that play in sequence
- **Glowing oscilloscope** visualizer fed by an `AnalyserNode`
- Animated synthwave scene — chrome sun + perspective grid

## 🎛️ Controls
| Keys | Action |
|------|--------|
| `A W S E D F T G Y H U J K` | Play notes (one octave) |
| `Z` / `X` | Shift octave down / up |
| Mouse | Click the keys |
| Wave / Reverb / Cutoff | Shape the sound |

## 🚀 Run it
Open `index.html` in a modern browser and click once to start the audio engine (browsers require a user gesture before playing sound).

With XAMPP: drop in `htdocs` and visit `http://localhost/synthwave-pad/`.

## 🧠 How it works
Each held key spawns an `OscillatorNode` → `GainNode` (ADSR-style envelope) → shared low-pass `BiquadFilterNode`. The filter output splits into a **dry** path and a **wet** path through a `ConvolverNode` whose impulse response is synthesized from decaying noise. An `AnalyserNode` taps the master bus to drive the oscilloscope.

## 📄 License
MIT.

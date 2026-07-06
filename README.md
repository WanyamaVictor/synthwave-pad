# Synthwave Pad

A playable browser synthesizer with a retro 80s aesthetic and a live oscilloscope. Every sound is generated in real time with the **Web Audio API** — no samples, no libraries.

![version](https://img.shields.io/badge/version-1.1.0-blue) ![tech](https://img.shields.io/badge/Web%20Audio-API-ff63c6) ![deps](https://img.shields.io/badge/dependencies-none-7ef9ff) ![license](https://img.shields.io/badge/license-MIT-yellow)

## Features
- **Playable** with your computer keyboard or by clicking the on-screen keys
- **4 waveforms** — saw, square, triangle, sine
- **Master volume** control
- **Real-time effects** — convolution **reverb** (procedurally generated impulse), a **low-pass filter** cutoff sweep, and a **tempo-synced feedback delay** (echo) with an on/off toggle and mix control
- **Tempo** control (BPM) that syncs both the echo time and the arpeggiator rate
- **Arpeggiator** mode — hold keys to build chords that play in sequence
- **Note-name labels** — optional toggle to show the note under each key
- **Glowing oscilloscope** plus a live **level (VU) meter**, both fed by an `AnalyserNode`
- Animated synthwave scene — pulsing chrome sun + perspective grid

## Controls
| Keys | Action |
|------|--------|
| `A W S E D F T G Y H U J K` | Play notes (one octave) |
| `Z` / `X` | Shift octave down / up |
| Mouse | Click the keys |
| Wave / Volume / Reverb / Cutoff | Shape the sound |
| Tempo | Set BPM (drives echo timing and arpeggiator rate) |
| Echo / Echo Mix | Toggle the tempo-synced delay and set its wet level |
| Note names | Show or hide note-name labels on the keys |
| Arpeggiator | Hold keys to sequence them at the current tempo |

## Run it
Open `index.html` in a modern browser and click once to start the audio engine (browsers require a user gesture before playing sound).

With XAMPP: drop in `htdocs` and visit `http://localhost/synthwave-pad/`.

## How it works
Each held key spawns an `OscillatorNode` → `GainNode` (ADSR-style envelope) → shared low-pass `BiquadFilterNode`. The filter output splits into a **dry** path, a **wet** path through a `ConvolverNode` whose impulse response is synthesized from decaying noise, and an **echo** path through a `DelayNode` with a feedback loop whose delay time is a dotted-eighth of the current tempo. Everything sums into a master `GainNode` (the volume control) that feeds an `AnalyserNode` driving both the oscilloscope and the RMS level meter.

## License
MIT.

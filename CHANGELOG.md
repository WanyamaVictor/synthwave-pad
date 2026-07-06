# Changelog

All notable changes to Synthwave Pad are documented here.

## [1.1.0] - 2026-07-04

### Added
- Tempo-synced feedback delay (echo) with an on/off toggle and a wet-mix control. The delay time tracks a dotted-eighth of the current tempo.
- Master volume control on the audio graph's master gain.
- Tempo (BPM) control that drives both the echo timing and the arpeggiator rate.
- Toggle to show note-name labels on the on-screen keys.
- Live level (VU) meter beside the oscilloscope, driven by the RMS of the analyser signal.

### Changed
- The arpeggiator now runs at a tempo-synced sixteenth-note rate instead of a fixed interval, and reschedules cleanly when the tempo changes.
- The retro sun now pulses subtly with a gentle scale and glow animation (respects reduced-motion preferences).
- Minor control-panel polish to accommodate the new controls.

## [1.0.0] - 2026-07-04

Initial release.

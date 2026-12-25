# Multi-Pass

Pi Roam plugin bringing [`pi-multi-pass`](https://github.com/hjanuschka/pi-multi-pass)
multi-subscription management, rotation pools (`round-robin`, `quota-first`,
`scheduled`, `custom`), fallback chains, named presets, and offline OAuth
account sharing (`pi-mp:` bundles) into Pi Roam.

Reuses `pi-multi-pass/lib/share.ts` and `pi-multi-pass/lib/model-choices.ts`
directly and shares `~/.pi/agent/multi-pass.json` + `~/.pi/agent/auth.json`
with the `pi` CLI extension.

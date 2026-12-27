# Illustrated cutout combat rig

This folder holds the approved live rig for the starter sword-and-shield hero and the Ember Skeleton Knight.

- `choreography.js` — fight timeline from the approved demo
- `rig-renderer.js` — layered cutout renderer from the approved demo
- `rigBattle.ts` — Little Steps wiring: loadout gate, child captions, and sound cues

The older sprite battle in `src/ui/battleStage.tsx` stays in place for other monsters, bosses, shop previews, and loadouts the rig cannot show (bow, staff, flame blade, fox, cloak).

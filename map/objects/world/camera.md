---
type: object
cluster: world
universe: live
status: verified
verified: 2026-12-05 99f8182
description: Camera follow and look-ahead
entity: src/camera/cameraRig.ts
---

# Camera

`CameraRig` in `src/camera/cameraRig.ts`: follows the active character with smoothing, a small deadzone, and look-ahead in the direction you move.

## Why this shape

Look-ahead shows more of where you're heading, eased so turning doesn't snap the view. The camera aims at the middle of the character, not the feet.

Art drawn at another size than its own gets stretched pixels when the camera stands between two px, so the drawn place is rounded and the smoothing is not. Slow-mo's push-in (1.12×) is not a whole size: pixels are uneven while it lasts.

## Shape

- deadzone 16 × 12 px: `src/camera/cameraRig.ts#constructor`
- `follow`: `src/camera/cameraRig.ts#follow`
- `update` each frame: `src/camera/cameraRig.ts#update`
- `src/camera/wholePixels.ts`: the camera is drawn at whole px and keeps its exact place for the next frame; dev zoom steps through whole sizes
- the level follows the new member after a swap: `src/scenes/LevelScene.ts#swapIn`

## Connected to

- **owned-by:** [level-scene](../flow/level-scene.md)
- **joins:** [tuning](../play/tuning.md) (`cameraLerp`, `lookahead`), [cutscenes](../look/cutscenes.md) (stop following and pan, then hand back)
- **looks-like-but-is-not:** screen shake and slow-mo zoom, which the level does on the camera directly.

## If you change this

- **Hits:** cutscenes take the camera away from the rig and give it back.
- **Does not hit:** the HUD, which is its own scene with its own camera.

## Surfaces

| Surface | Role |
|---|---|
| T panel | camera lerp and look-ahead |

## See

- Source: [src/camera/cameraRig.ts](../../../src/camera/cameraRig.ts)
- Design: [docs/players-input-camera-blueprint.md](../../../docs/players-input-camera-blueprint.md)

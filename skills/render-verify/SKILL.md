---
name: render-verify
description: |
  Shared verification primitive for every media rung: render headless, then
  assert on the artifact by PARSING it — DOM/selector checks via the baked
  Playwright, pixel readback via canvas getImageData or WebGL readPixels with a
  stable hash, and ffprobe for audio/video. Use whenever a rendered artifact
  must be checked. No vision, no GPU.
license: Apache-2.0
compatibility: claude-code codex opencode dsh hermes
---

# Render-verify (render → parse; no vision, no GPU)

The one verification primitive the output-medium ladder uses. A claim about a
rendered artifact with no parse step is not a claim.

## The invariant

1. Render headless and deterministically.
2. Assert on the artifact by PARSING it.
3. Never look at the artifact: no vision model, no image inspection, no GPU.

## DOM and selector assertions (baked Playwright)

Use the baked `playwright-cli`, or a small Node script, and assert on the DOM:

```bash
playwright-cli open file:///abs/dir/index.html
```

Then evaluate `document.querySelectorAll(".clip").length` and compare it to the
expected count. Prefer counting elements and reading `textContent`/attributes
over taking screenshots.

## Pixel readback (deterministic, no GPU)

When the check is genuinely visual, read pixels into memory and hash the buffer:

```js
const c = document.querySelector("canvas");
const px = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
// WebGL: gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, out)
```

Hash the buffer (for example SHA-256) and compare it to a recorded hash. Two
renders of the same deterministic source must produce the same hash. Headless
WebGL needs `--enable-unsafe-swiftshader`; if frames are unstable, treat the
rung as unverified rather than guessing.

## Media (ffprobe)

```bash
ffprobe -v error -select_streams v:0 -count_frames \
  -show_entries stream=codec_name,width,height,nb_read_frames \
  -show_entries format=duration -of json out.mp4
```

Assert frame count, dimensions, duration, and codec from the JSON — not from a
player.

## SVG structure

For text-DSL diagrams, XML-parse the SVG and count nodes/paths/labels (see the
`diagrams` skill). A parse failure or a wrong node count is a failed render.

## Determinism checklist

- Fixed timestep and fps; no wall-clock, no `Date.now()` in the render path.
- Seeded RNG only.
- No runtime network fetch; vendor every asset locally.
- Pin the renderer version.

## Never

- Never open a rendered artifact to eyeball it.
- Never route a rendered artifact through a vision or image-inspection step.
- Never require a GPU.

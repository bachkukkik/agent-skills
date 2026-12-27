---
name: explainer-video
description: |
  Produce an explainer video from authored HTML: HTML/CSS/JS frames captured
  deterministically and muxed to MP4 with the baked FFmpeg, then verified with
  ffprobe. Use for the video rung of the output-medium ladder. No vision, no GPU.
license: Apache-2.0
compatibility: claude-code codex opencode dsh hermes
---

# Explainer video (HTML source → deterministic MP4)

The video rung. The model authors HTML/CSS/JS; a deterministic capture step
turns fixed-timestep frames into an MP4; verification is ffprobe on the file.
The model never watches the video.

## Route: hyperframes (baked, pinned)

`hyperframes` (Apache-2.0) is installed globally at a pinned version. It renders
a composition directory to MP4 with the baked google-chrome-stable + ffmpeg.

Composition contract (one HTML file):

- the root element carries `data-composition-id`, `data-start`, `data-duration`,
  `data-width`, `data-height`;
- each animated element is a `.clip` with `data-start`, `data-duration`,
  `data-track-index`;
- a paused timeline is registered on `window.__timelines[<id>]` and seeked per
  frame.

Render, then verify by parsing:

```bash
cd my-composition
hyperframes render -o out.mp4
ffprobe -v error -select_streams v:0 -count_frames \
  -show_entries stream=nb_read_frames,width,height \
  -show_entries format=duration -of json out.mp4
```

Environment already baked: HYPERFRAMES_BROWSER_PATH (the shared Chrome),
HYPERFRAMES_FFMPEG_PATH / HYPERFRAMES_FFPROBE_PATH, HYPERFRAMES_NO_UPDATE_CHECK
and HYPERFRAMES_NO_TELEMETRY (freeze the pinned version). Also set
HYPERFRAMES_NO_AUTO_INSTALL=1 in scripts so it never fetches a browser.

## Determinism rules

- Fixed fps and duration; seek the timeline by frame index, not wall-clock.
- Seeded RNG only; no `Date.now()` in the render path.
- Vendor every asset (fonts, animation library, images) locally — no CDN fetch
  at render time.
- Regular Chrome lacks HeadlessExperimental.beginFrame, so hyperframes falls
  back to fixed-timestep screenshot capture; that path is still deterministic.
  Give Chrome at least 256 MB `/dev/shm`.
- A local TTS (espeak-ng) narrates with no API key; paid providers are opt-in.

## Fallback route: baked Chromium + ffmpeg only

If hyperframes is unavailable, capture frames with the baked Playwright/Chromium
at a fixed timestep and mux them with the baked ffmpeg:

```bash
ffmpeg -y -framerate 30 -i frames/%05d.png -c:v libx264 -pix_fmt yuv420p -r 30 out.mp4
```

Keep the frame source deterministic and verify the same way with ffprobe.

## Never

- Never watch the MP4 or call a vision model on a frame.
- Never use a GPU or a wall-clock-driven animation.

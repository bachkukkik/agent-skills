---
name: gateway-media-generation
description: Generate image, TTS, video, music through the host LiteLLM gateway.
---

# Gateway media generation (image · TTS · video · music)

All four modalities are served by the production provider stack behind ONE host LiteLLM gateway. Never call an engine directly; the gateway is the only door.

- Base: `$OPENAI_BASE_URL` (e.g. `http://host.docker.internal:4000`) — HTTP routes need `<base>/v1`.
- Auth: `Authorization: Bearer $OPENAI_API_KEY` (same value as `$LITELLM_API_KEY`). Both are in the shell env (profile `.env`, passthrough).
- One GPU hot-swaps chat/image/video/music, so the first media call can wait for a cold ComfyUI start: always use long timeouts (`curl -m 1800`) and poll async jobs.

## Prefer the Hermes tools when the session has them

- image → `image_generate` (provider openai, model `comfy/z-image-turbo`)
- speech → `text_to_speech` (model `tts`, voice `alloy`)
- video → `video_generate` (provider deepinfra → gateway, model `comfy/wan-ti2v-5b`)

## Music — no Hermes tool; call the gateway job API

ACE-Step 1.5: `ace-step-v15-turbo` (8 steps — drafts/BGM) or `ace-step-v15-quality` (50 steps — sung vocals; needs the host base checkpoint, fall back to turbo if it errors). Local output is the draft/BGM tier, not a release master.

```bash
B="${OPENAI_BASE_URL%/}"; [ "${B##*/}" = v1 ] || B="$B/v1"
AUTH="Authorization: Bearer $OPENAI_API_KEY"
# create -> 202 {id,status,model}
JOB=$(curl -sS -m 60 -H "$AUTH" -H 'Content-Type: application/json' -X POST "$B/audio/generations" \
  -d '{"model":"ace-step-v15-turbo","prompt":"warm lofi beat, mellow electric piano","seconds":30,"seed":-1}')
ID=$(printf '%s' "$JOB" | python3 -c 'import sys,json;print(json.load(sys.stdin)["id"])')
# poll until status == completed
for i in $(seq 1 60); do
  S=$(curl -sS -m 30 -H "$AUTH" "$B/audio/$ID")
  echo "$S" | python3 -c 'import sys,json;d=json.load(sys.stdin);print(d["status"],d.get("progress"))'
  echo "$S" | grep -q '"completed"' && break
  sleep 15
done
# download: FLAC (magic fLaC)
curl -sS -m 120 -o out.flac -w '%{http_code} %{content_type} %{size_download}\n' \
  -H "$AUTH" "$B/audio/$ID/content"
```

- Body: `prompt` (style), `lyrics` (optional, `[Verse]`/`[Chorus]` tags), `seconds` 10–240, `seed` (-1 = random).
- Poll path is `/v1/audio/<id>` (NOT `/v1/audio/generations/<id>`); the content route sniffs and serves `audio/flac`.
- The audio surface is a LiteLLM pass-through, so the ace-step ids do not appear in `GET /v1/models`.

## Raw gateway shapes (when a tool is missing)

- Image: `POST $B/images/generations` `{"model":"comfy/z-image-turbo","prompt":"…","size":"1024x1024"}` → 200 JSON `b64_json` (30–60 s warm, up to 1800 s cold). Do not use `gpt-image-2`.
- TTS: `POST $B/audio/speech` `{"model":"tts","input":"…","voice":"alloy"}` → 200 `audio/mpeg` (wav via `response_format`). Models: `tts` (en/zh), `tts-thai` (Thai, `voice: "ref-thai"`), `tts-en`.
- Video: `POST $B/videos` `{"model":"comfy/wan-ti2v-5b","prompt":"…"}` → queued job → poll `GET $B/videos/<id>` until `completed` → `GET $B/videos/<id>/content` → mp4 (≈1–2 min warm).
- Music: see above.

## Missing from the session's tool list?

Hermes tool lists come from `platform_toolsets.<platform>` (`api_server` for room/web-API runs, `cli` for CLI): `tts` and `video_gen` are NOT in the default `hermes-api-server` bundle (`video_gen` is default-off everywhere), so list them explicitly. Meanwhile the raw gateway shapes above still work from the terminal.

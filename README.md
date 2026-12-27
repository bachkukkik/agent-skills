# agent-skills

A small collection of agent skills.

These skills were written for an agent container image. Some paths and tools
they mention, such as `/usr/lib/node_modules` and `/opt`, are specific to that
image.

## Skills

| Skill | Purpose |
|-------|---------|
| `diagrams` | Render Graphviz or Mermaid text to SVG and verify by parsing the SVG. |
| `explainer-video` | Render HTML composition frames to MP4 and verify with ffprobe. |
| `gateway-media-generation` | Generate image, TTS, video and music through a host LiteLLM gateway. |
| `make-playbook` | Build a new site, app or game from a brief. |
| `render-verify` | Verify rendered artifacts by parsing DOM, pixels, or media with ffprobe. |
| `web-fetch-escalation` | Pick and drive the cheapest fetch rung for hard pages. |

## Usage

Clone this repository and pin a commit. Each directory under `skills/` is one
skill; copy or load the directories you need.

```sh
git clone https://github.com/bachkukkik/agent-skills.git
cd agent-skills
git checkout <commit-sha>
```

## Licence

Everything in this repository is MIT licensed (see `LICENSE`), except the
`diagrams`, `render-verify` and `explainer-video` skills, which are
Apache-2.0 (see `LICENSE-APACHE`).

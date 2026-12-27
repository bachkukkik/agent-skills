---
name: diagrams
description: |
  Render a text diagram DSL (Graphviz DOT or Mermaid) to SVG with a
  deterministic program, then verify the result by PARSING the SVG. Use for
  architecture, flow, sequence, and state diagrams. Never open, view, or
  describe the image — this engine is non-visual and the check is structural.
license: Apache-2.0
compatibility: claude-code codex opencode dsh hermes
---

# Diagrams (text DSL → deterministic SVG → parse)

The diagram rung of the output-medium ladder. The model writes text; a
deterministic renderer makes the SVG; verification parses the SVG. The model
must NEVER look at the rendered image.

## The rule

1. Author the diagram as a text DSL only (DOT or Mermaid).
2. Render it headless with a baked binary.
3. Verify by PARSING the produced SVG: XML-parse it, count graph nodes and
   edges, and assert the expected labels are present.

A diagram is correct when the parse passes, not when it looks right.

## Renderers (baked)

- Graphviz `dot` — DOT text DSL → SVG. No browser, fully deterministic.
- Mermaid `mmdc` (mermaid-cli) — Mermaid text DSL → SVG, driven by the baked
  google-chrome-stable (PUPPETEER_SKIP_DOWNLOAD=true; no second Chromium).

## Graphviz (no browser)

```bash
printf 'digraph G { rankdir=LR; a -> b; b -> c; }' > d.dot
dot -Tsvg d.dot -o d.svg
```

## Mermaid (headless Chromium)

```bash
mmdc -i d.mmd -o d.svg
```

`mmdc` reads PUPPETEER_EXECUTABLE_PATH=/usr/bin/google-chrome-stable from the
environment. If Chrome refuses to start, write a puppeteer config and pass it
with `-p`:

```json
{"executablePath": "/usr/bin/google-chrome-stable", "args": ["--no-sandbox"]}
```

## Verify by parsing (never by looking)

```python
import xml.etree.ElementTree as ET, re
raw = open("d.svg", encoding="utf-8").read()
root = ET.parse("d.svg").getroot()      # XML well-formedness check
assert root.tag.endswith("svg")
if "graph0" in raw:                     # Graphviz
    nodes = raw.count('class="node"')
else:                                   # Mermaid
    nodes = sum("node" in (g.get("class") or "").split() for g in root.iter())
visible = re.sub(r"<[^>]+>", " ", raw)
assert nodes >= 2, f"expected >= 2 nodes, got {nodes}"
assert "expected-label" in visible
print("diagram parse OK:", nodes, "nodes")
```

## Never

- Do not open the SVG in a browser or image viewer to check it.
- Do not call a vision model on the image.
- No GPU, no screenshot, no pixel inspection is part of this rung.

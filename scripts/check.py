#!/usr/bin/env python3
"""Check the structure and hygiene of the agent-skills repository."""

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SKILLS = ROOT / "skills"

EXPECTED = {
    "diagrams",
    "explainer-video",
    "gateway-media-generation",
    "make-playbook",
    "render-verify",
    "web-fetch-escalation",
}

REQUIRED = {
    "diagrams": [
        "dot -Tsvg",
        "mmdc -i",
        "ET.parse",
        "Do not call a vision model",
    ],
    "explainer-video": [
        "hyperframes render",
        "ffprobe",
        "HYPERFRAMES_BROWSER_PATH",
        "Never watch the MP4",
        "no API key",
        "paid providers are opt-in",
    ],
    "render-verify": [
        "document.querySelectorAll",
        "getImageData",
        "ffprobe",
        "playwright-cli",
        "Never route a rendered artifact through a vision",
    ],
}

FORBIDDEN = ["vision_analyze", "image_gen", "image_generate"]

NON_VISUAL = re.compile(
    r"non-?visual|no vision|never[^.]{0,60}(look|watch|open|view)|not look|without vision",
    re.IGNORECASE,
)

KEY_PATTERNS = [
    re.compile(r"sk-[A-Za-z0-9_-]{16,}"),
    re.compile(r"gh[pousr]_[A-Za-z0-9]{16,}"),
    re.compile(r"AKIA[A-Z0-9]{16}"),
    re.compile(r"xox[baprs]-[A-Za-z0-9-]{10,}"),
    re.compile(r"\bEXA_API_" + r"KEY=([^\s\"']+)"),
    re.compile(
        r"(?i)\b(?:api_key|apikey|token|secret|password|passwd)"
        + "="
        + r"([^\s\"']{16,})"
    ),
]

failures = []


def allowed_value(value):
    return value.startswith("$") or value.startswith("<") or value == "***"


def fail(message):
    failures.append(message)


def parse_frontmatter(text):
    lines = text.splitlines()
    if not lines or lines[0].strip() != "---":
        return None, "frontmatter does not open on line 1"
    closing = None
    for index in range(1, len(lines)):
        if lines[index].strip() == "---":
            closing = index
            break
    if closing is None:
        return None, "frontmatter does not close"
    fields = {}
    index = 1
    while index < closing:
        line = lines[index]
        match = re.match(r"^([A-Za-z0-9_-]+):\s*(.*)$", line)
        if match:
            key, value = match.group(1), match.group(2).strip()
            index += 1
            if value in ("", "|", ">", "|-", ">-"):
                block = []
                while index < closing and (lines[index].startswith(" ") or lines[index].startswith("\t")):
                    block.append(lines[index].strip())
                    index += 1
                value = " ".join(block).strip()
            else:
                if len(value) >= 2 and value[0] == value[-1] and value[0] in ('"', "'"):
                    value = value[1:-1]
            fields[key] = value
        else:
            index += 1
    body = "\n".join(lines[closing + 1:]).strip()
    return (fields, body), None


if not SKILLS.is_dir():
    fail("skills directory does not exist")
else:
    actual = {p.name for p in SKILLS.iterdir() if p.is_dir()}
    for name in sorted(EXPECTED - actual):
        fail(f"missing skill directory: {name}")
    for name in sorted(actual - EXPECTED):
        fail(f"unexpected skill directory: {name}")

    for name in sorted(EXPECTED):
        path = SKILLS / name / "SKILL.md"
        if not path.is_file():
            fail(f"{name}: missing SKILL.md")
            continue
        text = path.read_text(encoding="utf-8")
        parsed, error = parse_frontmatter(text)
        if error:
            fail(f"{name}: {error}")
            continue
        fields, body = parsed
        if fields.get("name") != name:
            fail(f"{name}: frontmatter name is {fields.get('name')!r}")
        if not fields.get("description"):
            fail(f"{name}: empty description")
        if not body:
            fail(f"{name}: empty body")
        for needle in REQUIRED.get(name, []):
            if needle not in text:
                fail(f"{name}: missing required text: {needle}")
        if name in ("diagrams", "render-verify", "explainer-video"):
            for word in FORBIDDEN:
                if word in text:
                    fail(f"{name}: contains forbidden text: {word}")
            if not NON_VISUAL.search(text):
                fail(f"{name}: missing non-visual rule")
            if name in ("render-verify", "explainer-video") and "no gpu" not in text.lower():
                fail(f"{name}: missing no-GPU statement")

    web_fetch = SKILLS / "web-fetch-escalation" / "SKILL.md"
    if web_fetch.is_file():
        parsed, error = parse_frontmatter(web_fetch.read_text(encoding="utf-8"))
        if parsed and "Use when" not in parsed[0].get("description", ""):
            fail("web-fetch-escalation: description does not contain 'Use when'")

    if not (SKILLS / "make-playbook" / "scripts" / "check_page.cjs").is_file():
        fail("make-playbook: missing scripts/check_page.cjs")

for path in sorted(ROOT.rglob("*")):
    if not path.is_file():
        continue
    try:
        data = path.read_text(encoding="utf-8", errors="ignore")
    except OSError as exc:
        fail(f"{path.relative_to(ROOT)}: cannot read: {exc}")
        continue
    for pattern in KEY_PATTERNS:
        for match in pattern.finditer(data):
            if match.groups() and allowed_value(match.group(1)):
                continue
            fail(f"{path.relative_to(ROOT)}: contains a key-shaped literal")
            break

for message in failures:
    print(message)
sys.exit(1 if failures else 0)

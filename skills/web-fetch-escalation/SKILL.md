---
name: web-fetch-escalation
description: Pick and drive the cheapest fetch rung — search, extract, curl_cffi, headed Chrome, Camoufox. Use when a page is a JS shell, 403, login form, or needs clicks.
---

# Web Fetch Escalation

The `## Tool routing` block in `SOUL.md` decides **which** rung a page class gets and when to stop. This file is the **how**: exact invocations, session handling, and the failure signals that make a promotion defensible. No route rule is repeated here — if a sentence reads like routing policy, the block owns it and this copy is the bug.

Vocabulary is fixed. **rung 3** = headed Chrome over CDP, **rung 4** = Camoufox. `2.5` and `3a` are subdivisions this file adds, because the block's single `browser` rung hides one cheap alternative and one trap.

## The ladder and what promotes each rung

The last column only places the block's signals on a map of what each rung costs and reaches — it does not re-decide them.

| Rung | Cost | Reaches | Promote when this is readable off the response |
|---|---|---|---|
| 1 `web_search` | one API call | candidate URLs, never content | you hold enough candidates to fetch |
| 2 `web_extract` | one HTTP round trip | served HTML, PDFs, server-rendered JSON | text < 2 KB while raw HTML > 50 KB; a JS-only shell; a login form; you must click or type |
| 2.5 `curl_cffi` | ~0 RAM, one socket | "Chrome 200 / Python 403" TLS checks | the URL answers a browser-shaped handshake 200 and a plain client 403/503 |
| 3a headless Chromium | 1.3–2.1 GB, 10 tabs | JS rendering, nothing more | **never chosen on this box** — see below |
| 3b headed Chrome/CDP `:9222` | one tree, persistent profile | JS, forms, your own logins, extensions | a headed fetch returns a bot-challenge page twice |
| 4 Camoufox | ~3.1 GB, 10 tabs | fingerprint checks stock Chrome fails | terminal — nothing promotes past it |

**3a is a trap, not a cheaper 3b.** Every Chromium tool leaks headless: either `HeadlessChrome` in the UA, or a metadata-less UA override that silently drops `sec-ch-ua`, leaving `userAgentData.brands` empty — which no real Chrome does. CreepJS scores Patchright headless 67 against 0 headed; Sannysoft fails 3 checks headless, 0 headed. This box already runs X/VNC, so the headed rung is the default and headless buys nothing but tells.

## Rung 1 — search, and why an empty result is not an answer

`web_search(q, limit=5)` returns title + URL + snippet. The default backend is `ddgs`: no key, no quota, an HTML scraper over DuckDuckGo's `html.`/`lite.` endpoints. In measurement it failed **4 of 4** calls (`TimeoutException` on `html.duckduckgo.com/html` three times, `DDGSException: No results found` once) and was rescued by the keyless ring each time.

`RatelimitException` is declared in `ddgs/exceptions.py` and **raised nowhere** in the package, so a 429/202 arrives as a generic exception, a timeout, or an empty list. You cannot branch on it. Consequence: **an empty result set means retry or climb, never "no such thing exists."**

Backend trade-off, stated not recommended:

- `exa` — first-class, semantic, cheapest per extracted page. Its keyless tier exists **only** as the hosted MCP endpoint (`mcp.exa.ai/mcp`), needs a direct IPv4 path, and 403s from IPv6 or proxied egress without saying why.
- `parallel` — best ranking (83 advanced / 82 fast) and cheapest per task measured ($4.63/1k tasks fast vs Exa auto's $53.17); free Launch tier needs no account.
- `brave` — literal inverted index; the only sane choice when the query names a page (`site:`, exact title, a filing). Neural ranking returns something semantically near, not the page you named.

Snippet-only providers cannot be cited. If the citation matters, force a rung-2 hop on the URL first — a 40-word snippet cited as a page is the most common silent fabrication in this pipeline.

## Rung 2 — web_extract and the two numbers that justify leaving it

```python
web_extract(urls=[url], char_limit=20000)   # PDF links work directly; 5 URLs per call
```

Read the per-URL `error` field, not just the merged content. Then get the pair the block's trigger needs — extracted text size against raw HTML size — because a genuinely thin page must not be mistaken for a rendered one:

```python
# probe.py — run with the interpreter that has curl_cffi
from curl_cffi import requests
r = requests.get(url, impersonate="chrome", timeout=30)
body = r.text
text = " ".join(body.split())
print(r.status_code, len(body), len(text))          # raw bytes vs visible text
```

Large raw HTML with tiny visible text is a client-rendered shell: the payload is a JS bundle, and no amount of re-extraction helps.

## Rung 2.5 — curl_cffi, the rung the block omits

A patched-libcurl binding that reproduces a browser's ClientHello and HTTP/2 SETTINGS byte-for-byte, so JA3/JA3N/Akamai hashes match real Chrome. No browser tree, no RAM. It clears the documented "Chrome gets 200, Python gets 403" class — header-consistency checks, basic Cloudflare, most header-branching targets.

```python
from curl_cffi import requests

r = requests.get(url, impersonate="chrome", timeout=30, allow_redirects=True)
challenged = (
    r.status_code in (403, 503)
    or "Just a moment" in r.text
    or "cf-chl" in r.text
    or "Ray ID" in r.text
)
print(r.status_code, len(r.text), challenged)
```

Run the 2×2 before spending RAM — `{requests, curl_cffi} × {this egress, any other egress}`:

- only the `requests` rows fail → TLS fingerprint → **this rung is the answer**, stop here;
- every client fails on one egress and all pass on another → IP reputation → no browser on earth fixes it;
- both clients fail everywhere with readable prose → policy refusal, terminal, report it.

Caveats that cost people an afternoon: `retry` covers transport errors, **not** 429/503. And Scrapling's `Fetcher` **is** curl_cffi behind a Scrapy-ish parser — installing both duplicates the transport, not the capability.

## Rung 3b — headed Chrome over CDP

The launch line is single-sourced in `lib/browser-flags.sh`. Source it; never paste a second flag list into a script, because two lists drift and one of them silently loses `--user-data-dir`.

```python
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.connect_over_cdp("http://127.0.0.1:9222")
    ctx = browser.contexts[0]                      # the persistent profile: logins, cookies, extensions
    page = ctx.pages[0] if ctx.pages else ctx.new_page()
    page.goto(url, wait_until="domcontentloaded", timeout=45_000)
    print(page.inner_text("body")[:4000])
```

Operational facts that are not optional here:

- **Reuse `contexts[0]`.** A fresh context throws away the profile, which is the entire reason this rung exists.
- **Extensions load at runtime** via the CDP `Extensions.loadUnpacked` command — this Chrome ignores `--load-extension`.
- **UA goes in the launch line**, not a CDP override: `--user-agent` reaches service workers and preserves Client Hints; the override does neither. Set the window size too — the default reports 800×600 with no taskbar.
- **Tabs cost ~250–300 MB each.** Two to four tabs, close them.
- **The human step is a handoff, not a message.** When a login or CAPTCHA blocks you, open the page, say which tab needs finishing in noVNC, and continue on the same context. Never ask for a credential in chat and never type one into a form.

## Rung 4 — Camoufox

Camoufox is a Firefox forked and patched at C++, fingerprints injected in the engine, BrowserForge device sampling. It is the only stack that passes headless fingerprint checks out of the box (CreepJS 6/0/0, identical to headed).

It lives in an **isolated venv**. The system `python3` does not have it:

```bash
/opt/camoufox/venv/bin/python -c "import camoufox; print(camoufox.__file__)"
camoufox-py -c "import camoufox"      # PATH shim, same venv
camoufox path                          # the baked browser build directory
```

An `ImportError` here means the wrong interpreter, not a missing install.

```python
# sync — persistent_context is the only shape that survives a restart
from camoufox.sync_api import Camoufox

with Camoufox(headless=False,
              persistent_context=True,
              user_data_dir="/data/camoufox/acct-a",
              fingerprint=PRESET) as ctx:
    page = ctx.new_page()
    page.goto(url, wait_until="domcontentloaded", timeout=60_000)
```

```python
# async mirror — same args, same semantics
from camoufox.async_api import AsyncCamoufox

async with AsyncCamoufox(headless=False, persistent_context=True,
                         user_data_dir="/data/camoufox/acct-a") as ctx:
    page = await ctx.new_page()
```

Identity model, and the mistake it invites:

- `NewContext()` gives many isolated identities inside **one** process — cheap, and they **cannot persist**. Nothing you log into survives the process.
- `persistent_context=True, user_data_dir=…` yields a `BrowserContext`: **one identity per process**, and the only shape where a login survives a restart. N warm identities therefore means N processes, not N contexts.
- `fingerprint=` (or a saved preset) keeps the persona stable across launches. Without it every launch redraws the device, and a randomised identity scores *worse* than a consistent invented one — one measured run presented a macOS UA on a Windows host and posted its worst fingerprint result in the same run.

**Memory is the binding constraint, not capability.** Measured: 3,061 MB settled PSS and 305% of a core with 10 tabs, against a 2 GB / 1024-pid container. A single-tree peak of ~1 GB fits and leaves ~1 GB for Hermes, the OD daemon and OpenCode — but only one tab, launched on demand, torn down after, and **never beside Chrome**. A Chrome tree is 13–20 processes, and Camoufox's idle RDD media decoder alone burned 174–193% of a core.

```bash
flock -w 120 /tmp/web-fetch.lock /opt/camoufox/venv/bin/python fetch_one.py
```

Serialize every browser rung behind that lock. HTTP rungs are nearly free and can run alongside.

**Two live degradations — report them, do not retry around them:**

1. **Akamai regression, daijro/camoufox#1037.** Stock Firefox passes where camoufox fails, bisected to the install's bundled `fonts/` + `fontconfig/`: they make Akamai's OS-font check report Windows (1) on a Linux host where official Firefox reports 5, plus 99 px vs 98 px text metrics and a 5 px shorter chrome shifting `innerHeight`. Mitigation, applied **before first launch**: strip both directories from the install and set `gfx.bundled-fonts.activate=0` in the profile's `user.js`.
2. **No GPU on this host.** Software-rendered WebGL fails Akamai where the same build with a GPU passes. Any llvmpipe path is itself a tell, so rung 4 is degraded here by construction.

## Logged-in sessions and multiple accounts

- **A session is a directory.** Persistence is `user_data_dir` plus `persistent_context=True`; nothing else keeps a cookie. Chrome's profile is on a bind mount so it survives restarts — that is the deployment's whole advantage, and it is also why a wiped profile costs a human re-login over VNC.
- **One process per identity.** Three accounts is three serialized launches behind the lock, each with its own directory. Running them concurrently is how you hit the 2 GB cap: three trees at ~1 GB is an OOM that also takes Hermes with it.
- **Keep the persona with the account.** Store the `fingerprint`/preset beside the account directory and reuse it. A persona that changes OS, locale or timezone between runs is a different user to the target, and the saved cookie becomes evidence of compromise rather than a session.
- **Egress must match the persona.** Set the proxy per profile, keep the exit stable across the session, and align locale/timezone to it. Per-request rotation voids the cookie you are trying to preserve, and a flagged exit is refused before any patching matters.
- **The two browsers do not share a jar.** A site already logged in on Chrome `:9222` must be logged in again on Camoufox, or vice versa. Choose the identity's browser once.
- **CAPTCHA and login are solved once per profile.** After the VNC handoff, subsequent runs reuse the state — for as long as the site's own session lifetime allows.

## Failure taxonomy

| Signal you can actually read | What it means | Next |
|---|---|---|
| 200, visible text < 2 KB, raw HTML > 50 KB | client-rendered shell; the HTML is a JS bundle | 3b |
| 200 whose payload is a 40-word snippet for a page you know is longer | snippet-only provider (ddgs, brave) treated as content | 2 on the URL, then cite |
| `error` on every URL, 200 with `results: []` | provider billed a success it could not serve | mark unverified; do not cite |
| 403/451 with readable prose (geo, licensing, ToS) | a refusal that explains itself — not a fingerprint problem | terminal; report the text |
| 403 with an empty body; `requests` fails and `curl_cffi` passes | TLS/JA3 fingerprint | 2.5 |
| Same failure from every client on one egress only | IP reputation | terminal; no browser fixes it |
| 429 + `Retry-After` | per-IP or per-account quota | back off or stop; never climb |
| 200 + "Just a moment" / `cf-chl` / `Ray ID` | managed challenge | 3b, then 4 (twice, then terminal) |
| Akamai denial on camoufox while stock Firefox is fine | the bundled-font regression | strip `fonts/`+`fontconfig/`, set the `user.js` flag, re-run once |
| Password input or a login form in the served HTML | a session is required | 3b, persistent profile, VNC handoff |
| `HeadlessChrome` in the UA, empty `userAgentData.brands` | headless leak | relaunch headed |
| Empty search result on a query you know has answers | ddgs swallowed a rate limit as emptiness | retry once, then climb — never "does not exist" |
| `402` mid-run | prepaid credits exhausted halfway through a fan-out | stop; the run degrades non-uniformly already |
| Firecrawl-style 60 s/task, timeouts piling up | wall-clock, not blocking | narrow to the pages that need rendering |

Log the promotion with its signal ("403, empty body, curl_cffi 200") on the request. Escalation is one-way per request; without the reason recorded, the next fetch for the same URL starts at the most expensive rung.

## Two trajectories

**Good — a docs page.** `web_search` returns three candidate URLs; `web_extract` on the best one returns 12 KB of readable markdown; done. No probe, no browser, no 3 GB. The stop condition fired because the text answered the question, not because a rung was exhausted.

**Good — a login wall.** `web_extract` returns 200 with a password form. Instead of retrying it, the agent takes 3b, reuses `contexts[0]`, asks the operator to finish the login in noVNC, and continues on the same context. The next run for that site reuses the profile with zero human input.

**Bad — climbing a refusal.** A 403 whose body says the title is unavailable in this region. The agent launches headless Chrome (still 403), then curls (still 403), then starts Camoufox for a 3 GB tree it did not need. Two rungs and a memory spike bought the same sentence it already had. The readable refusal was terminal at rung 2.

**Bad — concurrency instead of persistence.** Three accounts, three `NewContext()` calls in one Camoufox process to save memory. Nothing persists, so every run re-logs in; when it is "fixed" with three persistent processes, the container OOMs and takes the agent down with it. The correct shape is three serialized directories behind one lock.

## Tool hygiene

- **`puppeteer-extra-plugin-stealth` is a net loss** — measured 30 against plain puppeteer's 24: it fixes `navigator.webdriver` and breaks four checks (WebGL says Intel while `navigator.gpu` says apple; a Web Worker reports different `languages`, `hardwareConcurrency` and `webglRenderer` because the override lives on the main thread only). `undetected-chromedriver` and `rebrowser-patches` are stale or dead.
- **Do not let Crawl4AI or Scrapling launch their own browser.** `crawl4ai-setup` pulls Chrome for Testing, FFmpeg, a headless shell *and* a Patchright stack. Use their Markdown/extraction layer over the browser you already run; the second download is the duplicate.
- **MCP vs CLI is not a tool choice** — Scrapling, Crawl4AI and Firecrawl all ship MCP servers. Prefer the CLI/library for bulk (write to disk, parse locally, hand the model 20 lines); keep MCP for interactive one-offs where the model must choose the next click, since it round-trips whole pages through context.

## What this skill does not cover

- **Which rung, and when to stop** — the `## Tool routing` block. It owns the ladder, the promotion triggers and the stop conditions; this file never restates them.
- **Prohibitions that must never bend** — no credential in chat, no defeating an access control, no scraping past a machine-readable TDM opt-out. Those belong in a harness check or a hook, not in prose that a long context can truncate.
- **Search-backend configuration.** The trade-offs above are measurements, not a recommendation to change `web.search_backend`; that is an operator decision with a cost curve attached.

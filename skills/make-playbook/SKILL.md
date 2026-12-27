---
name: make-playbook
description: Use when building a new site, app or game from a brief.
---

# Make playbook

Working code is not the hard part. The usual failure is a tidy template: correct,
polished, and it could belong to any other business. Follow the steps in order.

## 1. Find the idea before any code

1. Open every supplied image. Note what only this subject has: a building, an object, a
   word in the name, a line from their own copy.
2. Write five one-line ideas for the first screen. Each names **something the visitor does**
   to that subject, not something they read.
3. Strike every idea that still works after swapping in a competitor's name. Build the best
   survivor and let it return later in the page (a reward, a game, the receipt).

Example: a paint shop with a photo of its grey wall. Weak: headline, button, photo beside it.
Strong: the wall fills the screen and the visitor rolls colour onto it.

## 2. First screen

- Use the best supplied photo edge to edge, as the scene itself. Never in a rounded card
  beside a headline.
- One headline, one action, visible without scrolling at 390 px and 1440 px.
- Do not use these template marks: small label above the heading; heading with one word in
  gold or italic; row of three statistics; floating badges over a photo; giant faded logo;
  01/02/03 cards; blurred colour blobs; section after section of identical cards.
- Brand material guides the design and is never content. No palette swatches, hex codes, font
  names or logo construction on the page.

## 3. Make requests real

| Asked for | Counts | Does not count |
|---|---|---|
| 3D | A canvas scene or model the visitor can turn or move through | A CSS tilt on a card |
| Parallax | Layers cut from the photo moving at different depths | A background sliding |
| Liquid glass | Clear panels over real imagery, bright edge, blur | Dark translucent boxes on a flat colour |
| Game | A choice, a moment of suspense, a result worth sharing | A form with a result |
| Shop | Every item has a picture (photo, drawn SVG or 3D), options, a correct total | An icon and a price |

If visitors include foreigners, add a language switch that changes every string.

## 4. Build in slices

1. Split the source into files (`data.js`, `scene.js`, `app.js`, `style.css`, `index.html`)
   in a folder under `$TMPDIR`, with a small build script that inlines them into one
   `index.html`. Only the finished file goes to the delivery folder.
2. Get the first screen right **before** writing the rest. Screenshot it, look, improve it.
3. Then add one feature at a time and run it before the next.
4. Resize photos to 1600 px WebP or smaller. Send long command or search output to a file and
   read only the lines you need, so your context lasts.
5. Use click handlers on `type="button"`, never a form submit: the chat preview blocks it.

Invented facts (age, awards, roasting schedule, prices, hours) are marked as samples or left out.

## 5. Check, look, fix: at least two rounds

```bash
node <this skill's directory>/scripts/check_page.cjs /path/index.html /path/shots
```

Fix every `FAIL`; read every `WARN` and fix it or know why it is fine. Then open
`first-desktop.jpg` and `first-phone.jpg` alone and answer honestly:

1. With the logo covered, could this be another business? If yes, go back to step 1.
2. Is there something to do in the first five seconds?
3. Which part looks cheapest? Rebuild that part.

Open the other screenshots too: look for overlaps, clipped text, empty areas and missing
glyphs. Then use every flow to its end with real taps, including wrong input. A second round
that changed nothing means you did not look hard enough at question 3.

Report only what you checked, and say what you did not.

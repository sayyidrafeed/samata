# Samata design system

Samata is read by lecturers checking a deck and by students who may use a screen reader, magnification or a simplified layout. The design system serves both: plain server-rendered HTML, one stylesheet of tokens, and nothing that depends on JavaScript.

Everything lives in `apps/api/src/platform/html.ts`: the `CSS` string, the page shell (`page()`), the lecturer bar (`bar()`), the brand mark and the check mark. There is no build step and no CSS framework. The React app in `apps/web` reads the same tokens from `apps/web/src/index.css`, mapped to the names shadcn/ui uses; change a token in both places. Views in `apps/api/src/modules/*/views.ts` use the class names below.

## Principles

1. **Readable first.** The typeface, sizes and contrast are chosen for low-vision readers before anything else.
2. **Colour means something.** Green is verified or the primary action, amber is a flag, blue is a link or the current step. Nothing is coloured for decoration.
3. **Flat surfaces.** Panels are separated by a 1px line or one tone step, never by a shadow or a gradient.
4. **The slide is the evidence.** In review, the original slide crop always sits beside Samata's version, on the sunk tone so it reads as source material.
5. **Works without script.** Every action is a real form or link. Scripts only add timing and a reload.

## Typeface

[Atkinson Hyperlegible Next](https://fonts.google.com/specimen/Atkinson+Hyperlegible+Next), drawn by the Braille Institute for low-vision readers (its slashed zero and open shapes keep 0/O, 1/l/I and 8/B apart). Loaded from Google Fonts at weights 400 and 700, with `system-ui` as the fallback when offline. All figures are tabular (`font-variant-numeric: tabular-nums` on `body`), so numbers line up in tables and counters.

| Role | Size | Weight |
| --- | --- | --- |
| Body (lecturer) | 17px / 1.55 | 400 |
| Body (student, screen reader) | 18px / 1.65 | 400 |
| Body (student, simplified) | 22px / 1.75 | 400 |
| h1 (lecturer screens) | 26px | 700 |
| h1 (student reading view) | 32px | 700 |
| h2 | 19px (student 22px) | 700 |
| Labels, chips, notes | 14-15px | 700 |

## Colour tokens

Defined on `:root`, redefined under `prefers-color-scheme: dark`. Views use only these variables.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--bg` | `#f3f4f6` | `#111419` | Page ground |
| `--panel` | `#ffffff` | `#181c23` | Cards, bar, sticky progress |
| `--sunk` | `#eceef2` | `#14171d` | Slide-crop column, empty states, meter track |
| `--ink` | `#141a26` | `#e9ecf2` | Text |
| `--muted` | `#4f5869` | `#a6adbb` | Secondary text (still AA on every surface) |
| `--line` | `#e1e4ea` | `#252a33` | Panel and row borders |
| `--line-strong` | `#a9afbb` | `#4b5465` | Control borders, table header rule |
| `--accent` | `#1d4fa8` | `#93b4f2` | Links, focus ring, current step |
| `--ok` / `--ok-soft` | `#146c45` / `#e1f1e8` | `#72cf9e` / `#13261c` | Verified, primary button |
| `--warn-ink` / `--warn-bg` / `--warn-line` | `#7a4100` / `#fff3dc` / `#e9c27a` | `#ffd68a` / `#2c230e` / `#5c4a1f` | Flags, demo banner |
| `--flag` | `#ffd27a` | `#7a5a14` | Highlighted table cell that a check disputes |

Radii: `--radius` 8px for panels, `--radius-s` 6px for buttons, inputs and notes. Chips are fully round.

## Brand

The mark is two bars of equal length, an equals sign: *samata* means equality. It sits before the wordmark in both bars and is the favicon. It is drawn inline (`brandMark`), so it takes `--accent`.

## Components

| Class | What it is |
| --- | --- |
| `.bar`, `.bar-in`, `.brand`, `.role`, `.bar-nav` | Top bar: mark and name, the workspace (lecturer or student), page links |
| `.student-bar` | Student bar, narrowed to the 760px reading column |
| `.button`, `button`, `.primary` | 44px minimum height. One primary (green) per screen area |
| `.chip.ok` `.warn` `.busy` `.todo` | Deck state on the home list |
| `.meter`, `.meter.busy` | Progress bar; the busy variant animates while converting |
| `.flow` (`.compact`) | The five steps from upload to students, with done, current and failed states |
| `.banner` | Demo mode and missing-key notices, bold lead word then the sentence |
| `.decks` / `.deck` | Deck list: one panel, rows split by lines |
| `.progress`, `.tally`, `.complete` | Review status, sticky at the top while scrolling the queue (static on phones) |
| `.item` (`.flagged`, `.done`), `.source`, `.output` | One review item: slide crop on the left, Samata's version and actions on the right. Flagged items get an amber edge |
| `.why`, `.checks` | Why a check flagged the item |
| `.flag` | The disputed table cell |
| `.verified` | Green note telling students everything shown was checked |
| `.switch` | Segmented control for the student reading profile |
| `.catalog` | Student catalogue list |
| `.empty` | Empty state, on the sunk tone |
| `.hint` | A limit or format beside a field, tied to it with `aria-describedby` |
| `.field-error`, `[aria-invalid=true]` | A refused value: the message sits under its field, names the problem and the fix, and keeps what was typed |
| `.last` (`.error`) | One line in the review progress bar saying what the last decision did, or why an edit was not saved |
| `errorPage()` | 404 and 500 pages in the language of the side the request came from |

Tables: rows are split by a 1px line, the header by a 2px line, no zebra stripes and no header fill. A column whose every cell is a number gets `data-num` (set in `apps/api/src/modules/student/render.ts`) and is right-aligned, header included.

## States

- **After a decision** the review page opens on the next waiting item (flagged first), moves focus to it, and says in the progress bar what was decided.
- **A decision is made once.** Buttons disable on submit, and the server ignores a second post for an item that is no longer a draft.
- **A refused edit** returns the page with the edit box open, the typed values kept, the invalid field focused and its message under it. Empty text, an empty list, a table without caption or rows, a row whose cell count differs from the header, and a figure without a description (unless decorative) are refused.
- **A refused upload** (no title, not a PDF by its first bytes, over 50 MB, no model key) returns the home page with the message and the typed title and course.

## Accessibility rules

- WCAG 2.2 AA. `bun run e2e` runs axe-core on every student page and on the review page, plus dark-mode contrast, and must stay at 0 violations.
- Visible focus everywhere: a 3px `--accent` outline.
- Touch targets at least 44px (40px inside the profile switch).
- One `h1` per page; every section has a heading; slide numbers are part of the heading text for screen readers.
- `prefers-reduced-motion` turns off every transition and the busy animation.
- Student pages are in Indonesian (`lang="id"`), lecturer pages in English.

## Changing the system

Change a token, not a view. Add a component class here when a view needs one, and keep the class names stable: `apps/api/scripts/e2e.ts` matches parts of the review markup (`class="source"`, `class="flag"`). Run `bun run check` and `bun run e2e` before committing.

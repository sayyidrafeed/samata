---
name: Samata
description: Slide decks turned into verified accessible material, reviewed on one continuous sheet.
colors:
  green: "#1c5a3b"
  green-hover: "#154830"
  on-green: "#ffffff"
  header: "#ffffff"
  on-header: "#171a18"
  on-header-soft: "#565d58"
  red: "#b42318"
  red-wash: "#fdf1ef"
  ink: "#171a18"
  ink-soft: "#565d58"
  desk: "#f6f6f3"
  sheet: "#ffffff"
  band: "#f0f4ef"
  rule: "#e3e6e1"
  rule-strong: "#858c86"
typography:
  headline:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
    fontSize: "2rem"
    fontWeight: 700
    lineHeight: 1.25
  title:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
  title-slide:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 700
  body-simplified:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "1.1875rem"
    fontWeight: 400
    lineHeight: 1.625
  body:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.625
  body-dense:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
  label:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
  numeral:
    fontFamily: "Atkinson Hyperlegible Mono, ui-monospace, Cascadia Mono, Consolas, monospace"
    fontSize: "inherit"
    fontWeight: 400
    fontFeature: "tnum"
rounded:
  sm: "6px"
  md: "8px"
spacing:
  row-x: "20px"
  row-y: "20px"
  cell-x: "12px"
  cell-y: "8px"
components:
  button-primary:
    backgroundColor: "{colors.green}"
    textColor: "{colors.on-green}"
    rounded: "{rounded.md}"
    height: "40px"
    padding: "0 16px"
  button-primary-hover:
    backgroundColor: "{colors.green-hover}"
  button-outline:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.green}"
    rounded: "{rounded.md}"
    height: "40px"
    padding: "0 16px"
  button-outline-hover:
    backgroundColor: "{colors.band}"
  button-danger:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.red}"
    rounded: "{rounded.md}"
    height: "40px"
    padding: "0 16px"
  button-danger-hover:
    backgroundColor: "{colors.red-wash}"
  button-ghost:
    textColor: "{colors.green}"
    rounded: "{rounded.md}"
    height: "40px"
    padding: "0 16px"
  input:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    height: "40px"
    padding: "0 12px"
  shell-lecturer:
    backgroundColor: "{colors.header}"
    textColor: "{colors.on-header}"
    height: "56px"
  shell-student:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
---

# Design System: Samata

## Overview

**Creative North Star: "Continuous Form"**

A deck is one continuous sheet of green-bar tractor-feed printout, and the release gate is its perforation. The cool white sheet lies on a pale green-grey desk; rows alternate with pale green bands so the eye can track across a long sheet; a dashed left gutter carries one tractor hole per item. The shell and primary actions are deep printer green. Text is printed with a two-colour ribbon: carbon ink for normal and verified text, ribbon red for flags and errors, nothing else.

The lecturer surface is dense and working: the slide crop and Samata's converted copy sit side by side at equal weight, decisions sit at the right edge, and a decided item moves above the perforation. The student surface is the same paper with the review chrome removed: a calm single column, no gutter, no decisions. The system refuses the SaaS admin default of a sidebar nav, stat cards and floating item cards.

**Key Characteristics:**
- One sheet per deck, rows divided by hairlines and green bands, never separate cards.
- A dashed perforation marks the release line; dashed rules also mark tallies, gutters and empty states.
- Two-colour ribbon: ink and red only for text meaning.
- Hyperlegible type throughout; mono only for numbers and sheet numbers.
- Small corners (4-6px), hairline rules, almost no shadow.

## Colors

A low-chroma green-grey paper world with one saturated green and one ribbon red. All tokens are CSS custom properties in `apps/web/src/index.css`; dark values replace them under `prefers-color-scheme: dark` (desk becomes near-black green, green lightens to a mint, red to a coral), so components never branch on theme.

### Primary
- **Printer Green** (green): primary buttons, links, outline buttons, focus ring, selection, checkbox accent, filled tractor holes, the "released" message.
- **Pressed Green** (green-hover): primary hover only.
- **Shell Green** (header): the lecturer header bar, with on-header for the brand and active nav, on-header-soft for inactive nav and the deck title.

### Tertiary
- **Ribbon Red** (red): flag reasons, flagged cells, errors, the reject button, the red-ringed hole of a flagged item.
- **Red Wash** (red-wash): the fill behind a flagged cell, an error notice, and danger hover.

### Neutral
- **Carbon Ink** (ink): body text and the heavy 2px rule under table headers and student section headings.
- **Faded Ink** (ink-soft): metadata, captions, empty states, rejected status.
- **Desk** (desk): page background under the sheet.
- **Sheet** (sheet): the paper itself, field backgrounds, the student header.
- **Green Bar** (band): even rows of every list and table, outline/ghost hover.
- **Hairline** (rule): row dividers and cell borders.
- **Perforation** (rule-strong): dashed rules, field borders, the open tractor hole, the scrollbar.

**The Two-Ribbon Rule.** Text carries meaning in ink or red. Red means flagged or failed and is never used for emphasis or decoration; every red signal also has words.

**The Green-Bar Rule.** Repeated rows alternate sheet and band (`even:` rows). Use banding instead of boxes to separate items.

## Typography

**Body Font:** Atkinson Hyperlegible Next (with system-ui)
**Numeral Font:** Atkinson Hyperlegible Mono (with ui-monospace), tabular figures

**Character:** One hyperlegible family at two weights (400, 700) carries the whole interface; the mono is the printer's figure set, used where digits must line up.

### Hierarchy
- **Headline** (700, 2rem, 1.25): page h1 on every page. The review h1 is "Verify before students see it".
- **Title** (700, 1.25rem to 1.375rem): section headings, deck titles, simplified-view table captions. Student slide headings sit on a 2px ink rule.
- **Body** (400, 1rem, 1.625): prose, capped at 68-70ch. The simplified student profile raises it to 1.1875rem.
- **Body dense** (400, 0.9375rem): tables, nav, buttons, tallies, notes.
- **Label** (400, 0.875rem): item headers, hints, metadata in faded ink.
- **Numeral** (mono, inherits size): table numbers, tally values, sheet numbers such as "3.2", slide numbers, step numbers.

**The Figures-Only Rule.** Mono is for numbers and sheet numbers only, never for decoration, labels or words. All `td`, `th` and `.num` get `tabular-nums`; numeric columns are right-aligned.

No uppercase, no letter-spacing, no display face.

## Layout

The lecturer shell is a 56px green bar and a main column capped at 90rem with 16px/32px side padding. The review page puts a 19rem sticky deck aside (title, tally, bulk accept) beside the sheet at `lg`; the sheet is a two-column grid of a 2.5rem dashed gutter and content, and at `xl` the content splits into crop, converted copy and an 11rem decision column. Below `xl` the decisions wrap under the content. The decks page uses a list beside a 24rem sticky "add a deck" panel.

The student shell centres a 48rem (max-w-3xl) column with generous top padding; tables become lists in the simplified profile.

Rhythm is 4px-based: rows pad 20px, table cells 12px by 8px, gaps 8px between buttons and 24-40px between page sections.

## Elevation & Depth

Flat paper. Depth comes from tone (sheet on desk, band rows) and rules. The one shadow lifts the current item off the sheet.

### Shadow Vocabulary
- **Lift** (`box-shadow: 0 10px 28px -12px rgb(16 40 26 / 0.35), 0 2px 6px -2px rgb(16 40 26 / 0.18)`; darker in dark mode): only on the current or focused review item, together with a 2px green inset outline and a sheet background.

**The One Lift Rule.** At most one row is lifted at a time, and only to say "this is the item you are on".

## Shapes

Small corners: 4px for fields, crops, notes and the grid editor; 6px for buttons, panels and the sheet's top edge. Tractor holes and progress holes are full circles. Rules are 1px hairlines; header rules are 2px ink; dashed rules (`rule-strong`) mark the item gutter, tally, empty states and demo notes. The release line is a 10px-period dashed perforation (the `perforation` utility) led by a mirrored scissors icon.

Icons are Lucide at stroke 1.75, set globally, always `aria-hidden` next to a text label. The brand mark is two equal bars.

## Components

### Buttons
Square-shouldered and bold, labels always paired with an icon or alone, never icon-only without a screen-reader name.
- **Shape:** 6px corners; heights 32 / 40 / 44px.
- **Primary:** printer green with on-green text; reserved for the single recommended action in view (the current item's next step, bulk accept, upload).
- **Outline (default):** sheet fill, 1.5px green border, green text, band on hover.
- **Danger:** same shape in red, red-wash on hover; used for Reject.
- **Ghost / Link:** green text, band hover or underline.
- **Focus / Disabled:** 2px green outline offset 2px; disabled at 55% opacity. Transitions are 150ms colour only.

### Inputs / Fields
- **Style:** sheet fill, 1px rule-strong border, 4px corners, 40px tall, placeholder in faded ink. Textareas size to content.
- **Focus:** border and 2px outline turn green.
- **Error:** `aria-invalid` turns border and outline red; errors are stated in red text with an icon.
- **Native controls:** select and checkbox stay native on purpose for screen readers (checkbox accent is green); do not swap in the Radix versions.
- **Labels:** bold 0.9375rem ink. The edit form's "Caption" label is relied on by tests.

### Navigation
- **Lecturer:** green header bar (`min-h-14`, wrapping cleanly on narrow viewports), brand mark and "Samata", then Decks, Barrier overview and Student catalogue. Inactive links in on-header-soft; active link bold on `--header-active`. The current deck title sits right-aligned from `md`.
- **Student:** sheet-coloured header with a hairline, the mark in green, "Ruang mahasiswa", a segmented reading-profile switch (Pembaca layar / Sederhana) whose current option is filled green, and a collapsible `Pengaturan bacaan` strip (text scale and Light / Dark / High-Contrast theme). Student content sits on the Continuous Form `bg-sheet` paper container.
- Both shells have a skip link and focus the new h1 after navigation.

### Review Item (signature)
One row of the sheet, an `article` with: the gutter hole (left gutter from `sm`, inline beside the sheet number on mobile; open ring waiting, red ring flagged or student-reported, green fill accepted, faded fill rejected); a mono bold sheet number and "Slide N, kind" label; a readable slide crop (0.85 scale with a 440px readable floor capped at natural size) with an inline **Inspect slide** dialog (full slide with bounding-box overlay or full-resolution crop) and an "Open crop" link; Samata's version with student reports or flag reasons in red above it; and Accept / Edit / Reject on a horizontal action bar below the content (reclaiming full column width for tables). Opening **Edit** replaces the read-only content directly beside the slide crop. Decided items without open student reports collapse above the perforation behind a "Verified (n)" disclosure, where lecturers can still Edit (appending a new version), Hide, or Restore.

### Data Table
Caption bold and left; 2px ink rule under the header; hairline rows with green-bar banding; first column is a row header. Flagged cells get red-wash fill, bold red text, a 2px inset red outline, a `data-flag` attribute and a visually hidden "(flagged)".

### Grid Editor
Edits a table cell by cell in a bordered sheet: borderless cell inputs, bold header inputs, numeric cells right-aligned in mono, flagged cells red as in the data table. Each cell is labelled "Row N, <column>[, flagged]"; remove buttons turn red-wash on hover. The whole grid gets a 2px red border when invalid.

### Tally
A definition list between two dashed rules: label left, mono figure right. The flagged line turns bold red when non-zero.

## Do's and Don'ts

### Do:
- **Do** build every list of items as rows on one sheet, hairline-divided with `even:` band rows.
- **Do** mark the release gate with the dashed perforation and its words, and move decided items above it.
- **Do** use the CSS custom properties; add dark values in the `prefers-color-scheme: dark` block rather than per component.
- **Do** write lecturer pages in English and student pages in Indonesian with `lang="id"`.
- **Do** meet WCAG 2.2 AA in light and dark; `bun run e2e` runs axe on both.
- **Do** keep test hooks stable: grid labels "Row N, <column>[, flagged]", `td[data-flag]` on flagged cells, the "Caption" label, the "Save and accept" button, and the h1 "Verify before students see it".
- **Do** give every status (hole, colour, lift) a text equivalent.

### Don't:
- **Don't** add a sidebar nav, stat cards or floating item cards.
- **Don't** use red for anything but flags, errors and Reject.
- **Don't** set words, labels or decoration in the mono face.
- **Don't** add review chrome (holes, gutter, decisions, perforation) to student pages.
- **Don't** add shadows beyond the single lift, or radii beyond 6px (holes excepted).
- **Don't** replace native select and checkbox with custom widgets.

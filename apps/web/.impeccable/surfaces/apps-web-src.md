---
version: 1
slug: "apps-web-src"
primary_target: "apps/web/src"
related_targets: []
---

# Samata web app (all surfaces)

Scope: every page of apps/web. Lecturer surfaces (deck list and upload, review queue) are Operate, English. Student surfaces (catalogue `/materi`, reader `/decks/:id/student`) are Read, Indonesian, `lang="id"`, screen reader and magnifier first.

Audience and job: lecturers verify AI-converted slide items against the slide region they came from and release them; students read only released items in a screen-reader or simplified profile.

Constraints: WCAG 2.2 AA in light and dark; nothing unverified reaches a student; demo mode and AI drafts labelled; e2e and axe gates must keep passing.

## Direction contract

THESIS: A deck is one continuous sheet of printout, and the release gate is its perforation. Refuses the SaaS admin default of a sidebar, stat cards and floating item cards.

OWN-WORLD: Green-bar tractor-feed printout. Cool white sheet on a pale green-grey desk; alternating pale green bands for row tracking; deep printer-green shell and primary; two-colour ribbon: carbon black for normal and verified text, ribbon red for flags and errors. Atkinson Hyperlegible Next for text, Atkinson Hyperlegible Mono with tabular figures for every number and sheet number. Square-ish 4-6px corners, hairline rules, dashed perforation rules. Lucide icons at 1.75 stroke.

STORY: The lecturer sees at once how much of the sheet is released, what is flagged, and the next item to check; each item pairs the slide crop with the converted copy at equal weight; deciding moves the item above the perforation. Students see a calm document with no review chrome.

FIRST VIEWPORT: Green header bar with the equals mark, Samata, and nav. Left column: deck title, course, ribbon tally (items, released, flagged, waiting) in mono, the release-gate sentence, and the bulk accept action. Right: the sheet, its tractor-hole gutter on the left filling as items are decided, the released stub above a dashed release line, then the queue rows, flagged first, the focused row lifted and outlined, the rest a step back. Raises kept: mono tabular numerals (Datamatics), stable sheet numbers like 3.2 (Catalog Sleeve), fixed-scale registered crops (Botanical Folio), claim and proof at equal weight (Monochrome Product), focused item lifts (Title Card Wall).

FORM: Continuous Form, position 6 of 7 on the grounded list. seed:af1bc1911dd030cb

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

# Samata prototype run playbook

Historical plan for the first overnight run (Node, Gemini). The current stack is in README.md.

Goal: a working Samata prototype for the STACK 2026 semifinal video and volunteer interviews. A lecturer uploads one slide deck, Samata converts it once into a canonical document, mechanical checks flag risky elements, the lecturer reviews each element beside its source crop, and students see only accepted elements rendered for their profile.

## Decisions taken from the moonshot round

- Release model: hold until verified. Students never see an element the lecturer has not accepted.
- Candidates 1-4: canonical document + per-profile render, evidence-linked review, number/table checks, NCAM layered descriptions.
- Out of scope for this run (Final Day / roadmap): Moodle LTI, student error flags, Olli charts, risk-sorted sampling, MathML.

## Definition of done (falsifiable)

`npm run verify` exits 0, and it checks:

1. Number check: on a seeded-error set, every injected wrong or missing number is flagged, and the clean set raises zero flags.
2. Table check: every seeded cell mismatch between two extractions is flagged at the right cell, and identical tables raise none.
3. Release gate: for random accept/reject assignments, the student HTML contains the content of accepted elements and never the content of any other element.
4. Accessibility: the student HTML for the sample deck, in both profiles, has 0 axe-core violations in Chromium.
5. End to end: a script uploads the sample PDF over HTTP, the pipeline produces elements with checks, a review accepts them, and the student page serves them.

The live Gemini path is reported separately. Without an API key it is NOT VERIFIED. The app runs in fixture mode and says so in the UI.

## Rigor

Medium-high. Everything is local and reversible (new repo, no deploy, no external writes), so no human gates. The risk is a demo that claims more than it does, so every simulated part is labelled in the UI and README.

## Phases

1. Scaffold: repo, TypeScript on Node 26, PGlite (real Postgres in-process, no server), schema, verify script skeleton.
2. Data shape: canonical element types, a Zod schema shared by the Gemini response schema and the DB.
3. Checks (riskiest logic first) with their seeded-error tests.
4. Renderer: canonical document to accessible HTML per profile, gated on accepted status, plus axe test.
5. Sample deck: a synthetic Statistika deck (text, table, bar chart, process diagram) rendered to PDF with a real text layer, and its recorded fixture output.
6. Pipeline: PDF to page PNG plus text layer (poppler), Gemini provider (live) or fixture provider, two table extractions, checks stored per element.
7. Web app: lecturer upload, review queue with source crop beside each element, accept/edit/reject, student view with profile switch.
8. End-to-end script, README with setup, limits and AI disclosure, technical design notes for the proposal.
9. Independent verification and trail review.

# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Two primary audiences, weighted equally, each with its own surface:

- **Lecturers** (first pilot: a lecturer teaching Statistika Dasar). They upload a lecture slide deck as a PDF, then check Samata's accessible version item by item against the original slide before releasing it. Job: verify quickly and with confidence that numbers, tables and chart data are right. Lecturer surfaces are in English.
- **Students with sensory access needs**, especially blind and low-vision students using a screen reader (NVDA, TalkBack) or magnification, and students who need a simplified layout. Job: read verified course material independently, without converting files themselves or asking peers. Student surfaces are in Indonesian (`lang="id"`).

Supporting audiences, not yet served by any surface: the campus Disability Service Unit (ULD) and LMS administrators.

## Product Purpose

Samata turns a lecture slide deck into one accessible document that a lecturer verifies before any student sees it. Students then read the verified document in the profile they need: screen reader (full tables, descriptions for every figure) or simplified (larger type, one idea per line, tables as lists).

Success: a student completes a task with the material (for example, finds a number in a table) faster and on their own; a lecturer verifies a deck in little time per item; no wrong value reaches a student.

## Positioning

Anthology Ally already drafts AI alt text per image and asks the instructor to approve it, so lecturer approval alone is not new. Samata's differences:

1. **The whole deck, once.** Every element (headings, text, lists, tables, charts, diagrams) becomes one structured document, verified once, rendered into every student profile.
2. **Evidence beside every claim.** Each converted item sits next to a crop of the slide region it came from.
3. **Mechanical checks before human review.** Numbers not on the slide, numbers dropped from the slide, and table cells where two independent extractions disagree are flagged and highlighted.
4. **Hold until verified.** Students receive only items the lecturer accepted. This is a confirmed team decision and replaces the submitted abstract's earlier wording, where students got an AI version at once.

## Operating Context

- Competition entry for STACK 2026 (GDG on Campus ITB), Case 1: Smarter Campus and Learning. Team Antek Antek Vitek. Semifinal proposal and 2-minute video due 30 November 2026; Top 10 announced 7 December; Final Day 16 December in Bandung. All submissions, video and pitch are in English.
- Pilot scope: one course, Statistika Dasar, starting with PDF slide decks. Video captions are planned, not built.
- Lecturer flow: upload PDF, background conversion, review queue (student reports and flagged items first, inline crop + full-slide inspector), accept / edit / reject, release, and an aggregate barrier overview (`/dashboard`) without student diagnoses. Student flow: public catalogue at `/materi`, reading the deck in a chosen profile, and anonymous error reporting on any released item back to the lecturer queue.
- Planned: Moodle integration via LTI 1.3 (Moodle was the most common LMS in the team survey), keyboard-navigable charts (Olli-style tree), and video captions.

## Capabilities and Constraints

- Stack: Bun workspace monorepo with `apps/api` (Hono JSON API, Zod, Vercel AI SDK, poppler, Postgres / PGlite, disk or S3/R2 blobs) and `apps/web` (React, Vite, TanStack Router, Tailwind v4, shadcn/ui components restyled to `docs/DESIGN.md`).
- Models: DeepSeek V4.1 Flash on NetraRuntime by default, Gemini optional. Without a key the app runs in demo mode on a hand-written fixture, and the UI must say so.
- Lecturer pages sit behind a single shared demo login; there are no accounts or roles yet.
- Number checks need a PDF text layer; slides without one are flagged as unchecked.
- Competition rules bind the product: planned features must never be presented as finished, and simulated data or mockups must be labelled.
- Open: when LMS integration replaces the standalone upload page and shared demo login.

## Brand Commitments

- Name: **Samata**, Sanskrit for equality. Tagline used in the abstract: "Education, Equal for Everyone".
- Voice: plain, factual, never overclaiming. Status words are precise ("AI draft", "edited by lecturer", "verified").

## Evidence on Hand

- Sample deck: `fixtures/statistika/` (six slides, two planted errors), a hand-written stand-in for model output.
- Conversion evals: gold labels for 61 pages of real statistics decks in `apps/api/evals/gold/` (statistika, ugm-sdp02, unindra-02 to 05). No eval results are committed yet.
- Measured: seeded-error tests for checks and the release gate; 0 axe-core violations on student and review pages (`bun run e2e`).
- Team survey of November 2026 (n=109) is cited in the abstract; part of its responses may have come through a paid survey-filling service, so it must be verified or qualified before reuse.
- Absent, never to be fabricated: user interviews (1-2 volunteers planned), lecturer timing tests, pilot results, testimonials, institutional partners.

## Product Principles

1. **Nothing unverified reaches a student.** The release gate is the product, not a setting.
2. **Make checking cheap.** The lecturer's eye is the last line of defence, so every flag shows its evidence at a glance.
3. **Honest status everywhere.** Demo mode, AI drafts and planned features are always labelled as what they are.
4. **One verified source, many readings.** Convert once, render per student profile.
5. **Works for assistive technology first.** Screen readers and magnification are primary paths, not fallbacks.

## Accessibility & Inclusion

WCAG 2.2 AA on every surface, checked by axe-core in `bun run e2e` in light and dark mode. Primary assistive technology: screen readers (NVDA, TalkBack) and magnification. Automated checks cover only part of accessibility; testing with screen-reader users is still to do.

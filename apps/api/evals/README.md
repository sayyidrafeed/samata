# Conversion evals

Measures how well slide conversion works, against gold labels, with numbers that can go into the proposal. The method follows Sergii Makarevych's eval articles: code graders first, gold labels from real cases, a do-nothing baseline, confidence intervals by page, and any LLM judge validated against people before it is trusted.

## Run

```sh
bun run eval                                   # all decks, arms baseline, fixture, llm
bun run eval -- --arms llm --repeats 3 --concurrency 4 --deck statistika
```

- `baseline` turns the text layer into one paragraph. A metric this scores well on is not evidence of anything.
- `fixture` replays the hand-written stand-in for decks that have one (only the sample).
- `llm` runs the configured model (`NETRA_API_KEY` or `GEMINI_API_KEY` in `.env`). It spends quota. Replies are cached in `evals/.cache` by model, prompt version (a hash of `extract.ts`), page image and repeat, so a rerun with nothing changed is free.

Results: `evals/results/latest.md` plus one JSONL file per arm and run.

## Metrics (per page, then averaged over pages)

| Metric | Meaning |
|---|---|
| elementRecall | Gold elements with a predicted element whose box overlaps at least 30% (IoU) |
| kindAccuracy | Of those, the share with the right kind (table, figure, ...) |
| bboxIoU | Mean overlap of matched boxes, how well the crop shown to the lecturer fits |
| textRecall | Gold words (3+ letters) that appear anywhere in the prediction |
| numberRecall / numberPrecision | Gold numbers found, and predicted numbers that are real |
| cellAccuracy | Table and chart-data cells equal to gold, by position |

The detector section plants one wrong number at a time in each gold table or chart cell and reports how many the checks in `checks.ts` catch, and how many correct pages they flag anyway.

With few pages the intervals are wide: at 20 pages each page moves a mean by about 5 points, and about 60 pages are needed to tell apart differences near 12 points. Report the interval, not just the mean.

## Adding a real deck

1. `bun evals/prepare.ts path/to/deck.pdf <name> "<course>"` renders pages and text layers into `evals/.work/<name>/`.
2. Write `evals/gold/<name>/page-<n>.json` as `{"elements": [{"bbox": [...], "content": {...}}]}`, the same shape the model returns. Copy numbers and table cells from the text layer, not from memory. Boxes are `[ymin, xmin, ymax, xmax]` on 0 to 1000.
3. Real decks without a stated licence stay out of git (`evals/gold/*/deck.pdf` is ignored); `deck.json` keeps the download URL, so fetch the PDF there and run step 1 again on a new machine.
4. Have a person check a sample (at least a quarter of the pages) and record agreement. Gold drafted with AI help says so in the proposal.

## Rules

- Whoever changes prompts or the extractor does not edit gold labels or graders in the same change. An agent tuning the prompt must not read or write `evals/gold/`.
- Compare variants on the same pages, one change at a time, and keep the baseline in every report.
- A description judge (an LLM checking alt text and long descriptions against the slide) is run on demand and only counts once its verdicts agree with a person's on about 30 items (Cohen's kappa at least 0.6).

// Conversion eval: every gold page through each arm, graded in code, reported with page-level CIs.
// Usage: bun evals/run.ts [--arms baseline,fixture,llm] [--repeats 3] [--concurrency 4] [--deck name]
// The llm arm spends model quota; its replies are cached by model, prompt version, page image and repeat.
import { $ } from "bun";
import { createHash } from "node:crypto";
import { mkdir, readdir } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";
import { checkPage } from "../src/modules/conversion/checks.ts";
import { fixtureExtractor, fixtureFor, llmExtractor } from "../src/modules/conversion/extract.ts";
import { modelsFromEnv } from "../src/modules/conversion/llm.ts";
import { Content, PageExtraction, type ExtractedElement } from "../src/shared/domain.ts";
import { gradePage, METRICS, type PageScore } from "./graders.ts";

const ROOT = new URL("..", import.meta.url).pathname;
const EVALS = join(ROOT, "evals");
const WORK = join(EVALS, ".work");
const CACHE = join(EVALS, ".cache");

const { values: args } = parseArgs({
  options: {
    arms: { type: "string", default: "baseline,fixture,llm" },
    repeats: { type: "string", default: "3" },
    concurrency: { type: "string", default: "4" },
    deck: { type: "string" },
  },
});

const DeckInfo = z.object({ pdf: z.string(), course: z.string(), source: z.string() });

type Page = { deck: string; number: number; png: string; text: string; gold: ExtractedElement[] };

type Arm = {
  name: string;
  repeats: number;
  convert(page: Page, repeat: number): Promise<ExtractedElement[] | null>;
};

type Row = {
  arm: string;
  deck: string;
  page: number;
  repeat: number;
  ms: number;
  error?: string;
  score?: PageScore;
};

async function loadPages(): Promise<{ pages: Page[]; pdfs: Map<string, string> }> {
  const decks = args.deck
    ? [args.deck]
    : (await readdir(join(EVALS, "gold"), { withFileTypes: true }))
        .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
        .map((entry) => entry.name);

  const pages: Page[] = [];
  const pdfs = new Map<string, string>();

  for (const deck of decks) {
    const dir = join(EVALS, "gold", deck);
    const info = DeckInfo.parse(await Bun.file(join(dir, "deck.json")).json());
    const pdf = join(ROOT, info.pdf);
    const work = join(WORK, deck);

    pdfs.set(deck, pdf);
    await mkdir(work, { recursive: true });

    const goldFiles = (await readdir(dir)).filter((f) => /^page-\d+\.json$/.test(f));

    for (const file of goldFiles) {
      const number = Number(/\d+/.exec(file)![0]);
      const png = join(work, `page-${number}`);

      if (!(await Bun.file(`${png}.png`).exists()))
        await $`pdftoppm -f ${number} -l ${number} -r 144 -png -singlefile ${pdf} ${png}`.quiet();

      pages.push({
        deck,
        number,
        png: `${png}.png`,
        text: await $`pdftotext -f ${number} -l ${number} -layout ${pdf} -`.text(),
        gold: PageExtraction.parse(await Bun.file(join(dir, file)).json()).elements,
      });
    }
  }

  return { pages: pages.sort((a, b) => a.deck.localeCompare(b.deck) || a.number - b.number), pdfs };
}

async function buildArms(names: string[], pdfs: Map<string, string>): Promise<Arm[]> {
  const arms: Arm[] = [];

  if (names.includes("baseline"))
    arms.push({
      name: "baseline (text layer as one paragraph)",
      repeats: 1,
      convert: async (page) => [
        {
          bbox: [0, 0, 1000, 1000],
          content: { kind: "paragraph", text: page.text.replace(/\s+/g, " ").trim() },
        },
      ],
    });

  if (names.includes("fixture")) {
    const fixtures = new Map<string, Awaited<ReturnType<typeof fixtureFor>>>();

    for (const [deck, pdf] of pdfs) fixtures.set(deck, await fixtureFor(pdf));

    arms.push({
      name: "fixture (hand-written stand-in with planted errors)",
      repeats: 1,
      convert: async (page) => {
        const fixture = fixtures.get(page.deck);

        return fixture
          ? fixtureExtractor(fixture.dir).extract(
              { number: page.number, png: page.png, text: page.text },
              "primary",
            )
          : null;
      },
    });
  }

  if (names.includes("llm")) {
    const models = modelsFromEnv(process.env);

    if (!models) {
      console.warn("llm arm skipped: set NETRA_API_KEY or GEMINI_API_KEY in .env to run it.");
    } else {
      const extractor = llmExtractor(models, process.env);
      // The prompt lives in extract.ts, so any prompt change invalidates the cache.

      const promptVersion = createHash("sha256")
        .update(await Bun.file(join(ROOT, "src/modules/conversion/extract.ts")).text())
        .digest("hex")
        .slice(0, 12);

      await mkdir(CACHE, { recursive: true });

      arms.push({
        name: `llm ${models.primary.label}`,
        repeats: Number(args.repeats),
        convert: async (page, repeat) => {
          const image = createHash("sha256")
            .update(await Bun.file(page.png).bytes())
            .digest("hex");

          const key = createHash("sha256")
            .update([models.primary.label, promptVersion, image, repeat].join("|"))
            .digest("hex");

          const cached = Bun.file(join(CACHE, `${key}.json`));

          if (await cached.exists()) return PageExtraction.parse(await cached.json()).elements;

          const elements = await extractor.extract(
            { number: page.number, png: page.png, text: page.text },
            "primary",
          );

          await Bun.write(cached, JSON.stringify({ elements }));

          return elements;
        },
      });
    }
  }

  return arms;
}

async function pool<T>(tasks: (() => Promise<T>)[], limit: number): Promise<T[]> {
  const results: T[] = [];
  let next = 0;

  await Promise.all(
    Array.from({ length: Math.min(limit, tasks.length) }, async () => {
      while (next < tasks.length) {
        const i = next++;

        results[i] = await tasks[i]!();
      }
    }),
  );

  return results;
}

// Percentile bootstrap over pages (repeats are averaged within a page first), seeded for reruns.
function bootstrap(values: number[], draws = 2000): [number, number] {
  let seed = 7;
  const rand = () => (seed = (seed * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32;

  const means = Array.from({ length: draws }, () => {
    let sum = 0;

    for (let i = 0; i < values.length; i++) sum += values[Math.floor(rand() * values.length)]!;

    return sum / values.length;
  }).sort((a, b) => a - b);

  return [means[Math.floor(draws * 0.025)]!, means[Math.floor(draws * 0.975)]!];
}

const pct = (x: number) => `${(x * 100).toFixed(0)}%`;

function report(arm: Arm, rows: Row[]) {
  const lines = [`### ${arm.name}`, ""];
  const failed = rows.filter((r) => r.error);
  const scored = rows.filter((r) => r.score);
  const pages = [...new Set(scored.map((r) => `${r.deck}#${r.page}`))];

  lines.push(
    `Pages: ${pages.length}, runs: ${rows.length}, failed runs: ${failed.length}, median latency: ${
      rows.length
        ? `${(rows.map((r) => r.ms).sort((a, b) => a - b)[Math.floor(rows.length / 2)]! / 1000).toFixed(1)} s`
        : "n/a"
    }`,
    "",
    "| Metric | Mean | 95% CI (by page) | Pages measured |",
    "|---|---|---|---|",
  );

  for (const metric of METRICS) {
    const perPage = pages.flatMap((p) => {
      const values = scored.flatMap((r) => {
        const value = `${r.deck}#${r.page}` === p ? r.score![metric] : null;

        return value === null ? [] : [value];
      });

      return values.length ? [values.reduce((s, v) => s + v, 0) / values.length] : [];
    });

    if (!perPage.length) continue;

    const [lo, hi] = bootstrap(perPage);
    const mean = perPage.reduce((s, v) => s + v, 0) / perPage.length;

    lines.push(`| ${metric} | ${pct(mean)} | ${pct(lo)} to ${pct(hi)} | ${perPage.length} |`);
  }

  if (arm.repeats > 1) {
    const flaky = pages.filter((p) => {
      const runs = scored.flatMap((r) =>
        `${r.deck}#${r.page}` === p ? [JSON.stringify(r.score)] : [],
      );

      return new Set(runs).size > 1;
    });

    lines.push(
      "",
      `Pages whose scores changed between repeats: ${flaky.length ? flaky.join(", ") : "none"}`,
    );
  }

  for (const f of failed)
    lines.push(`- failed: ${f.deck} page ${f.page} repeat ${f.repeat}: ${f.error}`);

  return lines.join("\n");
}

// How often the checks catch one changed number on a gold page, and how often they flag a correct
// page. A change counts as caught only when it changes that element's flags, so an element that was
// already flagged (for example as unverifiable) does not score a free catch. "Text layer alone"
// assumes the second extraction made the same mistake, so only the slide's own text can catch it.
function detectorReport(pages: Page[]) {
  let planted = 0;
  let caught = 0;
  let caughtByText = 0;
  let wrongFlags = 0;
  let uncheckable = 0;

  for (const page of pages) {
    const slide = { text: page.text, number: page.number };
    const clean = checkPage(slide, page.gold, page.gold);
    const codes = new Set(clean.flat().map((c) => c.code));

    if (codes.has("unverifiable-numbers") || codes.has("no-text-layer")) uncheckable++;

    if ([...codes].some((c) => c !== "unverifiable-numbers" && c !== "no-text-layer")) wrongFlags++;

    for (const [index, el] of page.gold.entries()) {
      const json = JSON.stringify(el.content);

      for (const [, written] of json.matchAll(/"(\d+(?:[.,]\d+)?)"/g)) {
        const changed = String(Number(written!.replace(",", ".")) + 7).replace(".", ",");

        const mutated = page.gold.map((g, i) =>
          i === index
            ? {
                ...g,
                content: Content.parse(JSON.parse(json.replace(`"${written}"`, `"${changed}"`))),
              }
            : g,
        );

        planted++;

        const before = JSON.stringify(clean[index]);

        if (JSON.stringify(checkPage(slide, mutated, page.gold)[index]) !== before) caught++;

        if (JSON.stringify(checkPage(slide, mutated, mutated)[index]) !== before) caughtByText++;
      }
    }
  }

  return [
    "### Checks as a detector",
    "",
    `Planted one wrong number in a table or chart cell: ${planted} times. Caught with a correct second extraction: ${caught} (${planted ? pct(caught / planted) : "n/a"}). Caught by the text layer alone, when both extractions make the same mistake: ${caughtByText} (${planted ? pct(caughtByText / planted) : "n/a"}).`,
    `Correct pages flagged as wrong anyway: ${wrongFlags} of ${pages.length}.`,
    `Pages with numbers the checks could not see (image tables or no text layer, flagged for a manual look): ${uncheckable} of ${pages.length}.`,
  ].join("\n");
}

const { pages, pdfs } = await loadPages();
const arms = await buildArms(args.arms!.split(","), pdfs);

const sections = [
  `# Samata conversion eval, ${new Date().toISOString().slice(0, 16)}Z`,
  "",
  `Decks: ${[...pdfs.keys()].join(", ")}. Gold pages: ${pages.length}. A prediction matches a gold element when their boxes overlap at least 30% (IoU).`,
  "",
];

for (const arm of arms) {
  const tasks = pages.flatMap((page) =>
    Array.from({ length: arm.repeats }, (_, repeat) => async (): Promise<Row> => {
      const started = performance.now();
      const base = { arm: arm.name, deck: page.deck, page: page.number, repeat };

      try {
        const predicted = await arm.convert(page, repeat);
        const ms = performance.now() - started;

        return predicted
          ? { ...base, ms, score: gradePage(page.gold, predicted) }
          : { ...base, ms, error: "no output for this deck" };
      } catch (error) {
        return { ...base, ms: performance.now() - started, error: String(error).slice(0, 200) };
      }
    }),
  );

  const rows = await pool(tasks, Number(args.concurrency));

  await mkdir(join(EVALS, "results"), { recursive: true });
  await Bun.write(
    join(
      EVALS,
      "results",
      `${new Date().toISOString().replace(/[:.]/g, "-")}-${arm.name.split(" ")[0]}.jsonl`,
    ),
    rows.map((r) => JSON.stringify(r)).join("\n"),
  );
  sections.push(report(arm, rows), "");
}

sections.push(detectorReport(pages));

const markdown = sections.join("\n");

await Bun.write(join(EVALS, "results", "latest.md"), markdown);

console.log(markdown);

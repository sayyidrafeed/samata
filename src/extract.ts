import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { generateText, tool } from "ai";
import { languageModel, type ModelRef } from "./llm.ts";
import { PageExtraction, type ExtractedElement } from "./domain.ts";

export type Pass = "primary" | "secondary";

type Env = Record<string, string | undefined>;

export type Extractor = {
  mode: "llm" | "fixture";
  model: string;
  extract(
    page: { number: number; png: string; text: string },
    pass: Pass,
  ): Promise<ExtractedElement[]>;
};

// Image description rules follow the NCAM/DIAGRAM Center STEM description guidance.
const PRIMARY_PROMPT = `You convert one lecture slide into structured, accessible content for blind and low-vision university students in Indonesia.
Return every meaningful element on the slide in reading order, with its bounding box as [ymin, xmin, ymax, xmax] scaled 0-1000.
Keep the slide's language (usually Bahasa Indonesia) and its exact wording. Copy every number exactly as written on the slide.
Element kinds:
- heading: the slide title or a section title.
- paragraph, list: body text.
- table: a caption and the full grid. Header row in "header", every other row in "rows", one string per cell.
- figure: charts, diagrams and photos.
  1. Decide first: if the image adds nothing beyond the text, use figureType "decorative" with empty descriptions.
  2. alt: one or two sentences saying what the image is and why it is on the slide.
  3. longDescription: title, then the main point, then details in reading order, using the course's own terms.
  4. For charts, put the plotted values in "data" as a table. Otherwise data is null.
  5. Never guess a value. If you cannot read a label or value, list it in "unreadable" and leave it out of the description.
Do not add facts, totals, averages or interpretations that are not on the slide.`;

const SECONDARY_PROMPT = `Independently extract every table and chart on this lecture slide, in reading order, with bounding boxes as [ymin, xmin, ymax, xmax] scaled 0-1000.
For a table, give the full grid exactly as printed. For a chart, give its plotted values in "data". Copy every number exactly as written.
Skip all other elements.`;

const recordPage = (pass: Pass) =>
  tool({
    description:
      pass === "primary"
        ? "Record every element on the slide."
        : "Record every table and chart on the slide.",
    inputSchema: PageExtraction,
  });

// Structured output goes through one forced tool call: every provider we target supports tools,
// while JSON-schema response formats are not universal (NetraRuntime's DeepSeek has none).
export function llmExtractor(models: { primary: ModelRef; check: ModelRef }, env: Env): Extractor {
  const clients = {
    primary: languageModel(models.primary, env),
    secondary: languageModel(models.check, env),
  };

  return {
    mode: "llm",
    model:
      models.primary.label === models.check.label
        ? models.primary.label
        : `${models.primary.label}, check ${models.check.label}`,
    async extract(page, pass) {
      const { toolCalls } = await generateText({
        model: clients[pass],
        temperature: 0,
        tools: { record_page: recordPage(pass) },
        toolChoice: { type: "tool", toolName: "record_page" },
        messages: [
          {
            role: "user",
            content: [
              { type: "image", image: await readFile(page.png), mediaType: "image/png" },
              {
                type: "text",
                text: `${pass === "primary" ? PRIMARY_PROMPT : SECONDARY_PROMPT}\n\nText layer of this slide:\n${page.text}`,
              },
            ],
          },
        ],
      });

      const call = toolCalls.find((c) => c.toolName === "record_page");

      if (!call)
        throw new Error(
          `${models[pass === "primary" ? "primary" : "check"].label} returned no record_page call for page ${page.number}.`,
        );

      return PageExtraction.parse(call.input).elements;
    },
  };
}

// Hand-written stand-in extractions for known decks, keyed by the PDF's hash. Used when no API key is set.
const FIXTURES = {
  statistika: new URL("../fixtures/statistika/", import.meta.url),
};

export async function fixtureFor(pdf: string): Promise<{ name: string; dir: URL } | null> {
  const hash = createHash("sha256")
    .update(await readFile(pdf))
    .digest("hex");

  for (const [name, dir] of Object.entries(FIXTURES)) {
    const known = createHash("sha256")
      .update(await readFile(new URL("deck.pdf", dir)))
      .digest("hex");

    if (known === hash) return { name, dir };
  }

  return null;
}

export function fixtureExtractor(dir: URL): Extractor {
  return {
    mode: "fixture",
    model: "hand-written stand-in for model output (no live call)",
    async extract(page, pass) {
      const recorded = JSON.parse(await readFile(new URL(`page-${page.number}.json`, dir), "utf8"));

      return PageExtraction.parse({ elements: recorded[pass] }).elements;
    },
  };
}

export const sampleDeckPdf = new URL("../fixtures/statistika/deck.pdf", import.meta.url).pathname;

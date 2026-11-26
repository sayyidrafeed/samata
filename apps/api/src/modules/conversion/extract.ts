import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { generateText } from "ai";
import { z } from "zod";
import { languageModel, type ModelRef } from "./llm.ts";
import { BBox, Content, PageExtraction, type ExtractedElement } from "../../shared/domain.ts";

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

const SECONDARY_PROMPT = `Independently extract ONLY the tables and charts on this lecture slide, in reading order, with bounding boxes as [ymin, xmin, ymax, xmax] scaled 0-1000.
For a table, give the full grid exactly as printed. For a chart, give its plotted values in "data". Copy every number exactly as written.
Skip all headings, paragraphs, bullet lists, diagrams and photos.
If this slide has no tables and no charts, reply with exactly {"elements": []}.`;

const PRIMARY_REPLY_FORMAT = `Reply with one JSON object and nothing else, shaped like this:
{"elements": [ {"bbox": [120, 80, 480, 920], "content": CONTENT}, ... ]}
Every element must have BOTH "bbox" (a flat array of 4 numbers 0-1000: [ymin, xmin, ymax, xmax]) and "content" (a JSON object with "kind").
CONTENT is exactly one of:
{"kind": "heading", "text": "..."}
{"kind": "paragraph", "text": "..."}
{"kind": "list", "ordered": false, "items": ["...", "..."]}
{"kind": "table", "caption": "...", "table": {"header": ["...", "..."], "rows": [["...", "..."]]}}
{"kind": "figure", "figureType": "chart" | "diagram" | "photo" | "decorative", "alt": "...", "longDescription": "...", "data": {"header": [...], "rows": [[...]]} or null, "unreadable": []}
List each element once. A table is one "table" element, never one paragraph per row.`;

const SECONDARY_REPLY_FORMAT = `Reply with one JSON object and nothing else, shaped like this:
{"elements": [ {"bbox": [120, 80, 480, 920], "content": CONTENT}, ... ]}
Every element must have BOTH "bbox" (a flat array of 4 numbers 0-1000: [ymin, xmin, ymax, xmax]) and "content" (a JSON object with "kind").
CONTENT is ONLY one of:
{"kind": "table", "caption": "...", "table": {"header": ["...", "..."], "rows": [["...", "..."]]}}
{"kind": "figure", "figureType": "chart", "alt": "...", "longDescription": "...", "data": {"header": ["...", "..."], "rows": [["...", "..."]]}, "unreadable": []}
If there are no tables or charts on the slide, reply with {"elements": []}.`;

// Some smaller vision models wrap a single bounding box in an extra array: [[y1, x1, y2, x2]].
const RawPageExtraction = z.object({
  elements: z.array(
    z.object({
      bbox: z.union([BBox, z.tuple([BBox]).transform(([box]) => box)]),
      content: Content,
    }),
  ),
});

// Parses the model's reply at the boundary; models sometimes wrap the JSON in a code fence.
export function parsePageReply(reply: string): ExtractedElement[] {
  const json = reply
    .trim()
    .replace(/^```(?:json)?\s*/, "")
    .replace(/\s*```$/, "");

  return RawPageExtraction.parse(JSON.parse(json)).elements;
}

const ATTEMPTS = 2;

// Structured output as JSON in plain text, checked by Zod. A forced tool call with the union schema
// made DeepSeek on NetraRuntime emit only the first two element kinds and loop until truncated.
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
      const image = await readFile(page.png);

      const prompt =
        pass === "primary"
          ? `${PRIMARY_PROMPT}\n\n${PRIMARY_REPLY_FORMAT}\n\nText layer of this slide:\n${page.text}`
          : `${SECONDARY_PROMPT}\n\n${SECONDARY_REPLY_FORMAT}\n\nText layer of this slide:\n${page.text}`;

      let lastError: unknown;

      for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
        const { text, finishReason } = await generateText({
          model: clients[pass],
          temperature: 0.2,
          maxOutputTokens: 4000,
          maxRetries: 5,
          messages: [
            {
              role: "user",
              content: [
                { type: "file", data: image, mediaType: "image/png" },
                { type: "text", text: prompt },
              ],
            },
          ],
        });

        try {
          return parsePageReply(text);
        } catch (error) {
          lastError = error;
          console.warn(
            `page ${page.number} ${pass}: unusable reply (finish ${finishReason}), attempt ${attempt} of ${ATTEMPTS}`,
          );
        }
      }

      throw new Error(`Page ${page.number} (${pass} pass) gave no usable reply.`, {
        cause: lastError,
      });
    },
  };
}

// Hand-written stand-in extractions for known decks, keyed by the PDF's hash. Used when no API key is set.
const FIXTURES = {
  statistika: new URL("../../../fixtures/statistika/", import.meta.url),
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

export const sampleDeckPdf = fileURLToPath(
  new URL("../../../fixtures/statistika/deck.pdf", import.meta.url),
);

// Registers a real lecture deck for labelling: copies the PDF, renders each page, and writes the
// text layer next to it. Gold labels are then written by hand (or drafted and checked) per page.
// Usage: bun evals/prepare.ts <deck.pdf> <name> "<course>"
import { $ } from "bun";
import { copyFile, mkdir } from "node:fs/promises";
import { join } from "node:path";

const [pdf, name, course] = process.argv.slice(2);

if (!pdf || !name || !course)
  throw new Error('Usage: bun evals/prepare.ts <deck.pdf> <name> "<course>"');

const root = new URL("..", import.meta.url).pathname;
const gold = join(root, "evals", "gold", name);
const work = join(root, "evals", ".work", name);

await mkdir(gold, { recursive: true });

await mkdir(work, { recursive: true });

await copyFile(pdf, join(gold, "deck.pdf"));

const pages = Number(/^Pages:\s+(\d+)/m.exec(await $`pdfinfo ${pdf}`.text())![1]);

for (let page = 1; page <= pages; page++) {
  await $`pdftoppm -f ${page} -l ${page} -r 144 -png -singlefile ${pdf} ${join(work, `page-${page}`)}`.quiet();
  await Bun.write(
    join(work, `page-${page}.txt`),
    await $`pdftotext -f ${page} -l ${page} -layout ${pdf} -`.text(),
  );
}

await Bun.write(
  join(gold, "deck.json"),
  JSON.stringify(
    { pdf: `evals/gold/${name}/deck.pdf`, course, source: "real lecture deck" },
    null,
    2,
  ),
);

console.log(`${pages} pages rendered to ${work}. Write gold labels as ${gold}/page-<n>.json.`);

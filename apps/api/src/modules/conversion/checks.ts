import type { Check, Content, DataTable, ExtractedElement } from "../../shared/domain.ts";

// Digits only: "1.250" and "1250" match, and so do "3,5" and "3.5" (Indonesian vs English decimals).
// The cost is that 3.5 and 35 also collide; acceptable for a flagging aid, not a proof.
const NUMBER = /\d+(?:[.,]\d+)*/g;
const canon = (token: string) => token.replace(/[.,]/g, "").replace(/^0+(?=\d)/, "");

// Canonical value -> the token as written, so flags quote the slide's own spelling.
export function numbersIn(text: string): Map<string, string> {
  const found = new Map<string, string>();

  for (const [token] of text.matchAll(NUMBER))
    if (!found.has(canon(token))) found.set(canon(token), token);

  return found;
}

const cells = (t: DataTable) => [...t.header, ...t.rows.flat()];

export function textOf(c: Content): string {
  switch (c.kind) {
    case "heading":
    case "paragraph":
      return c.text;
    case "list":
      return c.items.join("\n");
    case "table":
      return [c.caption, ...cells(c.table)].join("\n");
    case "figure":
      return [c.alt, c.longDescription, ...(c.data ? cells(c.data) : [])].join("\n");
  }
}

const normCell = (s: string) => s.normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase();

export function diffTables(a: DataTable, b: DataTable): Check | null {
  const gridA = [a.header, ...a.rows];
  const gridB = [b.header, ...b.rows];
  const rowLengthsA = gridA.map((r) => r.length).join(",");
  const rowLengthsB = gridB.map((r) => r.length).join(",");

  if (rowLengthsA !== rowLengthsB) {
    return {
      code: "table-shape",
      message: `The two extractions disagree on table shape (${gridA.length} vs ${gridB.length} rows). Check the whole table.`,
    };
  }

  const mismatched: [number, number][] = [];

  for (const [r, row] of gridA.entries()) {
    for (const [c, cell] of row.entries()) {
      if (normCell(cell) !== normCell(gridB[r]![c]!)) mismatched.push([r, c]);
    }
  }

  if (mismatched.length === 0) return null;

  return {
    code: "table-cell",
    message: `${mismatched.length === 1 ? "1 cell differs" : `${mismatched.length} cells differ`} between the two extractions.`,
    cells: mismatched,
  };
}

// The text layer keeps a table row on one line, so a cell whose number is not on the line that
// holds the rest of its row is wrong even when that number appears elsewhere on the slide.
export function rowMismatches(table: DataTable, sourceText: string): Check | null {
  const lines = sourceText.split("\n").map(numbersIn);
  const mismatched: [number, number][] = [];

  for (const [r, row] of table.rows.entries()) {
    const values = row.flatMap((cell, c) => [...numbersIn(cell).keys()].map((n) => ({ n, c })));

    if (values.length < 2) continue;

    const best = lines.reduce(
      (top, line) => {
        const hits = values.filter((v) => line.has(v.n)).length;

        return hits > top.hits ? { line, hits } : top;
      },
      { line: new Map<string, string>(), hits: 0 },
    );

    if (best.hits * 2 < values.length) continue;

    for (const v of values) if (!best.line.has(v.n)) mismatched.push([r + 1, v.c]);
  }

  if (mismatched.length === 0) return null;

  return {
    code: "row-mismatch",
    message:
      mismatched.length === 1
        ? "1 cell does not match its row on the slide."
        : `${mismatched.length} cells do not match their rows on the slide.`,
    cells: mismatched,
  };
}

function tableOf(c: Content): DataTable | null {
  if (c.kind === "table") return c.table;

  if (c.kind === "figure") return c.data;

  return null;
}

// Checks one page: every element against the page's own PDF text layer, and each table or chart
// against the matching element of an independent second extraction (matched by reading order).
export function checkPage(
  page: { text: string; number: number },
  primary: ExtractedElement[],
  secondary: ExtractedElement[],
): Check[][] {
  const sourceText = page.text;
  const source = numbersIn(sourceText);
  const hasTextLayer = sourceText.trim().length > 0;
  const secondaryTables = secondary.flatMap((e) => tableOf(e.content) ?? []);
  let tableIndex = 0;

  const perElement = primary.map((el) => {
    const checks: Check[] = [];

    if (!hasTextLayer) {
      checks.push({
        code: "no-text-layer",
        message: "This slide has no text layer, so numbers could not be checked against it.",
      });
    } else {
      const own = [...numbersIn(textOf(el.content))];
      const invented = own.flatMap(([n, written]) => (source.has(n) ? [] : [written]));

      // Most of several numbers missing from the text layer means the table or chart is almost
      // always a pasted image (a few small values like 2 match by chance), so "invented" would be
      // wrong; the honest flag is that the values could not be checked.
      if (own.length >= 3 && invented.length >= own.length * 0.8) {
        checks.push({
          code: "unverifiable-numbers",
          message:
            "Most of these numbers are not in the slide's text layer (it is probably a pasted image), so they could not be checked. Compare every value with the slide.",
        });
      } else if (invented.length > 0) {
        checks.push({
          code: "invented-number",
          // "; " keeps Indonesian decimal commas (74,3) readable in a list.
          message: `Not found on the source slide: ${invented.join("; ")}.`,
          values: invented,
        });
      }
    }

    const table = tableOf(el.content);
    const unverifiable = checks.some((c) => c.code === "unverifiable-numbers");

    // Only real tables: a chart's values sit above its bars, not on one line per data row.
    const rows =
      el.content.kind === "table" && hasTextLayer && !unverifiable
        ? rowMismatches(el.content.table, sourceText)
        : null;

    if (rows) checks.push(rows);

    if (table) {
      const other = secondaryTables[tableIndex++];

      const diff = other
        ? diffTables(table, other)
        : {
            code: "table-shape" as const,
            message: "The second extraction found no matching table.",
          };

      if (diff) checks.push(diff);
    }

    if (el.content.kind === "figure" && el.content.unreadable.length > 0) {
      checks.push({
        code: "unreadable-value",
        message: `The model could not read: ${el.content.unreadable.join("; ")}.`,
      });
    }

    return checks;
  });

  if (hasTextLayer && primary.length > 0) {
    const covered = numbersIn(primary.map((e) => textOf(e.content)).join("\n"));

    // The slide's own number in the corner is on the text layer but is not content.
    const missing = [...source].flatMap(([n, written]) =>
      covered.has(n) || n === String(page.number) ? [] : [written],
    );

    if (missing.length > 0) {
      // A dropped value most likely belongs to a table or chart, so show it there.
      const target = Math.max(
        0,
        primary.findIndex((e) => tableOf(e.content) !== null),
      );

      perElement[target]!.push({
        code: "missing-numbers",
        message: `Numbers on this slide that no converted element mentions: ${missing.join("; ")}.`,
        values: missing,
      });
    }
  }

  return perElement;
}

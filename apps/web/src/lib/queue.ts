import type { Element } from "@samata/api/domain";

// The order items wait in: flagged first, then the ones that passed every check, each in slide order.
export function waiting(elements: Element[]) {
  const drafts = elements.filter((e) => e.status === "draft");

  return [
    ...drafts.filter((e) => e.checks.length > 0),
    ...drafts.filter((e) => e.checks.length === 0),
  ];
}

// Where to go after a decision: the item below it in the queue, else the first one still waiting.
export function nextAfter(before: Element[], after: Element[], decided: string) {
  const queue = waiting(before);
  const left = new Set(waiting(after).map((e) => e.id));

  const next = queue
    .slice(queue.findIndex((e) => e.id === decided) + 1)
    .find((e) => left.has(e.id));

  return next?.id ?? waiting(after)[0]?.id ?? null;
}

// A stable sheet number per item: slide 3, second item is 3.2. It reads the same in every list.
export function sheetNumbers(elements: Element[]) {
  const numbers = new Map<string, string>();
  const seen = new Map<number, number>();

  for (const e of [...elements].sort((a, b) => a.page - b.page || a.ord - b.ord)) {
    const n = (seen.get(e.page) ?? 0) + 1;

    seen.set(e.page, n);
    numbers.set(e.id, `${e.page}.${n}`);
  }

  return numbers;
}

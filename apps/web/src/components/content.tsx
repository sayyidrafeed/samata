import type { Content, DataTable } from "@samata/api/domain";
import { useId } from "react";
import { cn } from "@/lib/utils.ts";

// "review" shows the lecturer what students will get, in the screen-reader form, with figure details open.
export type View = "screen-reader" | "simplified" | "review";

// Numbers line up digit for digit when right-aligned: 412, 1.204, 74,3, 12%.
const NUMBER = /^[-+]?[\d.,\s]+%?$/;

const sentences = (text: string) =>
  text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

// flagged holds [row, col] with row 0 as the header, as the checks produce them.
export function Table({
  table,
  caption,
  flagged = [],
  compact = false,
}: {
  table: DataTable;
  caption: string;
  flagged?: [number, number][];
  compact?: boolean;
}) {
  const captionId = useId();
  const isFlagged = (r: number, c: number) => flagged.some(([fr, fc]) => fr === r && fc === c);

  const numeric = (c: number) =>
    c > 0 && table.rows.length > 0 && table.rows.every((row) => NUMBER.test(row[c] ?? ""));

  const cell = (r: number, c: number) =>
    cn(
      "border-b border-rule align-top",
      compact ? "px-2.5 py-1.5" : "px-3 py-2",
      numeric(c) ? cn("text-right", r > 0 && "font-mono tabular-nums") : "text-left",
      isFlagged(r, c) && "bg-red-wash font-bold text-red outline-2 -outline-offset-2 outline-red",
    );

  return (
    <div className="space-y-2">
      {/* The caption sits outside the scroll area so it is never clipped; it still names the table. */}
      <p id={captionId} className="font-bold">
        {caption}
      </p>
      <div
        tabIndex={0}
        className="overflow-x-auto rounded-sm focus-visible:outline-2 focus-visible:outline-green"
      >
        <table aria-labelledby={captionId} className="w-full border-collapse text-[0.9375rem]">
          <thead>
            <tr className="border-b border-rule-strong">
              {table.header.map((h, c) => (
                <th
                  key={c}
                  scope="col"
                  className={cn(
                    cell(0, c),
                    "border-b-0 font-bold",
                    !compact && "sm:whitespace-nowrap",
                  )}
                  data-flag={isFlagged(0, c) || undefined}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, r) => (
              <tr key={r} className="even:bg-band">
                {row.map((value, c) =>
                  c === 0 ? (
                    <th
                      key={c}
                      scope="row"
                      className={cn(cell(r + 1, c), "font-normal")}
                      data-flag={isFlagged(r + 1, c) || undefined}
                    >
                      {value}
                    </th>
                  ) : (
                    <td
                      key={c}
                      className={cell(r + 1, c)}
                      data-flag={isFlagged(r + 1, c) || undefined}
                    >
                      {value}
                      {isFlagged(r + 1, c) && <span className="sr-only"> (flagged)</span>}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RowsAsList({ table }: { table: DataTable }) {
  return (
    <ul className="space-y-2">
      {table.rows.map((row, r) => (
        <li key={r} className="rounded-sm bg-band px-4 py-3">
          {row.map((cell, c) => (
            <span key={c} className="block">
              {table.header[c] ?? ""}:{" "}
              <span className={cn(NUMBER.test(cell) && "font-mono tabular-nums")}>{cell}</span>
            </span>
          ))}
        </li>
      ))}
    </ul>
  );
}

function FigureView({
  content,
  view,
  imageSrc,
  flagged,
}: {
  content: Extract<Content, { kind: "figure" }>;
  view: View;
  imageSrc?: string;
  flagged: [number, number][];
}) {
  if (content.figureType === "decorative")
    return view === "review" ? (
      <p className="text-ink-soft">Decorative, hidden from screen readers.</p>
    ) : null;

  const figure = (
    <figure className="space-y-2">
      {imageSrc && (
        <img
          src={imageSrc}
          alt={content.alt}
          loading="lazy"
          decoding="async"
          className="max-w-full rounded-sm border border-rule bg-slide-paper"
        />
      )}
      <figcaption className="max-w-[68ch]">{content.alt}</figcaption>
    </figure>
  );

  if (view === "simplified")
    return (
      <div className="space-y-3">
        {figure}
        {content.longDescription.trim().length > 0 && (
          <details className="group rounded-sm border border-rule-strong bg-sheet">
            <summary className="cursor-pointer px-4 py-2.5 font-semibold text-green">
              Penjelasan lengkap gambar
            </summary>
            <div className="border-t border-rule px-4 py-3">
              <ul className="space-y-2">
                {sentences(content.longDescription).map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
          </details>
        )}
        {content.data && <RowsAsList table={content.data} />}
      </div>
    );

  return (
    <div className="space-y-3">
      {figure}
      <details
        open={view === "review"}
        className="group rounded-sm border border-rule-strong bg-sheet"
      >
        <summary className="cursor-pointer px-4 py-2.5 font-semibold text-green">
          {view === "review" ? "Full description" : "Deskripsi lengkap"}
        </summary>
        <div className="space-y-4 border-t border-rule px-4 py-3">
          <p className="max-w-[68ch] leading-relaxed">{content.longDescription}</p>
          {content.data && (
            <Table
              table={content.data}
              caption={
                view === "review" ? `Chart data: ${content.alt}` : `Data grafik: ${content.alt}`
              }
              flagged={flagged}
              compact={view === "review"}
            />
          )}
        </div>
      </details>
    </div>
  );
}

export function ContentView({
  content,
  view,
  imageSrc,
  flagged = [],
}: {
  content: Content;
  view: View;
  imageSrc?: string;
  flagged?: [number, number][];
}) {
  const simple = view === "simplified";

  switch (content.kind) {
    case "heading":
      return view === "review" ? (
        <p className="text-xl font-bold">{content.text}</p>
      ) : (
        <h3 className="text-xl font-bold">{content.text}</h3>
      );
    case "paragraph":
      return simple ? (
        <ul className="space-y-3">
          {sentences(content.text).map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ul>
      ) : (
        <p className="max-w-[68ch] leading-relaxed">{content.text}</p>
      );
    case "list": {
      const List = content.ordered ? "ol" : "ul";

      return (
        <List className={cn("space-y-1.5 pl-6", content.ordered ? "list-decimal" : "list-disc")}>
          {content.items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </List>
      );
    }

    case "table":
      return simple ? (
        <div className="space-y-3">
          <h3 className="text-xl font-bold">{content.caption}</h3>
          <RowsAsList table={content.table} />
        </div>
      ) : (
        <Table
          table={content.table}
          caption={content.caption}
          flagged={flagged}
          compact={view === "review"}
        />
      );
    case "figure":
      return <FigureView content={content} view={view} imageSrc={imageSrc} flagged={flagged} />;
  }
}

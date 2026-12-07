import type { DataTable } from "@samata/api/domain";
import { Columns3, Rows3, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button.tsx";
import { cn } from "@/lib/utils.ts";

const cellInput =
  "h-9 w-full min-w-[4.5rem] bg-transparent px-2 text-[0.9375rem] text-ink focus-visible:bg-sheet focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-green";

const NUMBER = /^[-+]?[\d.,\s]+%?$/;

// Edits a table cell by cell, so a value can never slip into the wrong column.
export function GridEditor({
  id,
  table,
  onChange,
  flagged = [],
  invalid,
  describedBy,
}: {
  id: string;
  table: DataTable;
  onChange: (table: DataTable) => void;
  flagged?: [number, number][];
  invalid?: boolean;
  describedBy?: string;
}) {
  const width = table.header.length;
  const isFlagged = (r: number, c: number) => flagged.some(([fr, fc]) => fr === r && fc === c);
  const colName = (c: number) => table.header[c]?.trim() || `column ${c + 1}`;

  const setHeader = (c: number, value: string) =>
    onChange({ ...table, header: table.header.map((h, i) => (i === c ? value : h)) });

  const setCell = (r: number, c: number, value: string) =>
    onChange({
      ...table,
      rows: table.rows.map((row, i) => (i === r ? row.map((v, j) => (j === c ? value : v)) : row)),
    });

  const addRow = () =>
    onChange({ ...table, rows: [...table.rows, Array.from({ length: width }, () => "")] });

  const addColumn = () =>
    onChange({ header: [...table.header, ""], rows: table.rows.map((row) => [...row, ""]) });

  const removeRow = (r: number) =>
    onChange({ ...table, rows: table.rows.filter((_, i) => i !== r) });

  const removeColumn = (c: number) =>
    onChange({
      header: table.header.filter((_, i) => i !== c),
      rows: table.rows.map((row) => row.filter((_, i) => i !== c)),
    });

  const scroller = useRef<HTMLDivElement>(null);

  // On a narrow screen the flagged cell can sit past the right edge; bring it into view when the grid opens.
  useEffect(() => {
    const box = scroller.current;
    const cell = box?.querySelector<HTMLElement>("td[data-flagged]");

    if (box && cell && cell.offsetLeft + cell.offsetWidth > box.clientWidth)
      box.scrollLeft = cell.offsetLeft - box.clientWidth / 2 + cell.offsetWidth / 2;
  }, []);

  return (
    <div className="space-y-2">
      <div
        ref={scroller}
        id={id}
        role="group"
        aria-label="Table cells"
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        tabIndex={-1}
        className={cn(
          "overflow-x-auto rounded-sm border bg-sheet outline-none",
          invalid ? "border-red border-2" : "border-rule-strong",
        )}
      >
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-rule-strong">
              {table.header.map((h, c) => (
                <th key={c} scope="col" className="border-r border-rule p-0 last:border-r-0">
                  <div className="flex items-center">
                    <input
                      aria-label={`Header, column ${c + 1}`}
                      value={h}
                      onChange={(e) => setHeader(c, e.target.value)}
                      className={cn(cellInput, "font-bold")}
                    />
                    {width > 1 && (
                      <button
                        type="button"
                        onClick={() => removeColumn(c)}
                        className="mr-0.5 grid size-9 shrink-0 cursor-pointer place-items-center rounded-sm text-ink-soft hover:bg-red-wash hover:text-red"
                      >
                        <X aria-hidden="true" className="size-4" />
                        <span className="sr-only">Remove column {colName(c)}</span>
                      </button>
                    )}
                  </div>
                </th>
              ))}
              <th className="w-9" aria-hidden="true" />
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, r) => (
              <tr key={r} className="border-b border-rule last:border-b-0 even:bg-band">
                {Array.from({ length: Math.max(width, row.length) }, (_, c) => (
                  <td
                    key={c}
                    data-flagged={isFlagged(r + 1, c) || undefined}
                    className={cn(
                      "border-r border-rule p-0 last:border-r-0",
                      isFlagged(r + 1, c) && "bg-red-wash outline-2 -outline-offset-2 outline-red",
                    )}
                  >
                    <input
                      aria-label={`Row ${r + 1}, ${colName(c)}${isFlagged(r + 1, c) ? ", flagged" : ""}`}
                      value={row[c] ?? ""}
                      onChange={(e) => setCell(r, c, e.target.value)}
                      className={cn(
                        cellInput,
                        NUMBER.test(row[c] ?? "") && c > 0 && "text-right font-mono",
                        isFlagged(r + 1, c) && "font-bold text-red",
                      )}
                    />
                  </td>
                ))}
                <td className="w-9 p-0 text-center">
                  <button
                    type="button"
                    onClick={() => removeRow(r)}
                    className="grid size-9 cursor-pointer place-items-center rounded-sm text-ink-soft hover:bg-red-wash hover:text-red"
                  >
                    <X aria-hidden="true" className="size-4" />
                    <span className="sr-only">Remove row {r + 1}</span>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="ghost" onClick={addRow}>
          <Rows3 aria-hidden="true" />
          Add row
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={addColumn}>
          <Columns3 aria-hidden="true" />
          Add column
        </Button>
      </div>
    </div>
  );
}

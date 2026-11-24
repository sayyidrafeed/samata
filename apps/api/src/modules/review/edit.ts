import type { Content, DataTable } from "../../shared/domain.ts";

export type EditProblem = { field: string; message: string };

const trimTable = (t: DataTable): DataTable => ({
  header: t.header.map((h) => h.trim()),
  // A row left completely empty in the grid is dropped, not kept as blanks.
  rows: t.rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some(Boolean)),
});

// A row with more or fewer cells than the header would shift every value after it into the wrong column.
function raggedRow(t: DataTable) {
  const at = t.rows.findIndex((r) => r.length !== t.header.length);

  return at < 0
    ? null
    : `Row ${at + 1} has ${t.rows[at]!.length} cells but the header has ${t.header.length}. Add or remove a cell so the columns line up.`;
}

// A lecturer edit is trimmed, then refused on the one field that needs fixing.
export function checkEdit(edit: Content): { content: Content } | EditProblem {
  switch (edit.kind) {
    case "heading":
    case "paragraph": {
      const text = edit.text.trim();

      return text
        ? { content: { kind: edit.kind, text } }
        : {
            field: "text",
            message: `A ${edit.kind} cannot be empty. Type its text, or reject the item instead.`,
          };
    }

    case "list": {
      const items = edit.items.map((s) => s.trim()).filter(Boolean);

      return items.length
        ? { content: { ...edit, items } }
        : { field: "items", message: "A list needs at least one item." };
    }

    case "table": {
      const caption = edit.caption.trim();
      const table = trimTable(edit.table);

      if (!caption)
        return {
          field: "caption",
          message: "Give the table a caption; screen readers announce it first.",
        };

      if (!table.header.some(Boolean) || !table.rows.length)
        return {
          field: "grid",
          message: "A table needs a header row and at least one row of cells.",
        };

      const ragged = raggedRow(table);

      return ragged ? { field: "grid", message: ragged } : { content: { ...edit, caption, table } };
    }

    case "figure": {
      const alt = edit.alt.trim();
      const data = edit.data && trimTable(edit.data);
      const ragged = data && raggedRow(data);

      if (edit.figureType !== "decorative" && !alt)
        return {
          field: "alt",
          message: "Describe the figure in one sentence, or set its type to decorative.",
        };

      if (ragged) return { field: "grid", message: ragged };

      return {
        content: {
          ...edit,
          alt,
          longDescription: edit.longDescription.trim(),
          data: data && data.rows.length ? data : null,
        },
      };
    }
  }
}

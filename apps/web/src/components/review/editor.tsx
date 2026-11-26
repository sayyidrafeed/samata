import type { Content, DataTable } from "@samata/api/domain";
import { CircleAlert, LoaderCircle, Plus } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button.tsx";
import { Input, fieldClass } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import { cn } from "@/lib/utils.ts";
import { GridEditor } from "./grid-editor.tsx";

export type Problem = { field: string; message: string };

const FIGURE_TYPES = ["chart", "diagram", "photo", "decorative"] as const;

// The editor keeps what the lecturer typed; a refused save comes back with the one field to fix.
export function Editor({
  id,
  content,
  flagged,
  problem,
  saving,
  onSave,
  onCancel,
}: {
  id: string;
  content: Content;
  flagged: [number, number][];
  problem: Problem | null;
  saving: boolean;
  onSave: (content: Content) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<Content>(content);
  const form = useRef<HTMLFormElement>(null);

  // Opening the editor puts the caret in its first field.
  useEffect(() => {
    form.current?.querySelector<HTMLElement>("input, textarea, select")?.focus();
  }, []);
  const field = (name: string) => `${id}-${name}`;
  const errorId = `${id}-err`;

  const invalid = (name: string) =>
    problem?.field === name ? { "aria-invalid": true as const, "aria-describedby": errorId } : {};

  // A refused save moves focus to the field that needs fixing.
  useEffect(() => {
    if (problem) document.getElementById(`${id}-${problem.field}`)?.focus();
  }, [problem, id]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSave(draft);
  };

  const message = (name: string) =>
    problem?.field === name && (
      <p id={errorId} className="flex items-start gap-1.5 text-[0.9375rem] font-bold text-red">
        <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        {problem.message}
      </p>
    );

  const text = (name: string, label: string, value: string, set: (v: string) => void, rows = 3) => (
    <div className="space-y-1.5">
      <Label htmlFor={field(name)}>{label}</Label>
      <Textarea
        id={field(name)}
        rows={rows}
        value={value}
        onChange={(e) => set(e.target.value)}
        {...invalid(name)}
      />
      {message(name)}
    </div>
  );

  const grid = (table: DataTable, set: (t: DataTable) => void) => (
    <div className="space-y-1.5">
      <p className="text-[0.9375rem] font-bold" id={field("grid-label")}>
        Cells
      </p>
      <GridEditor
        id={field("grid")}
        table={table}
        onChange={set}
        flagged={flagged}
        invalid={problem?.field === "grid"}
        describedBy={problem?.field === "grid" ? errorId : undefined}
      />
      {message("grid")}
    </div>
  );

  let fields;

  switch (draft.kind) {
    case "heading":
    case "paragraph":
      fields = text("text", "Text", draft.text, (t) => setDraft({ ...draft, text: t }), 4);
      break;
    case "list":
      fields = (
        <>
          {text(
            "items",
            "Items, one per line",
            draft.items.join("\n"),
            (t) => setDraft({ ...draft, items: t.split("\n") }),
            5,
          )}
          <label className="flex items-center gap-2 text-[0.9375rem]">
            <input
              type="checkbox"
              className="size-4"
              checked={draft.ordered}
              onChange={(e) => setDraft({ ...draft, ordered: e.target.checked })}
            />
            Numbered list
          </label>
        </>
      );
      break;
    case "table":
      fields = (
        <>
          <div className="space-y-1.5">
            <Label htmlFor={field("caption")}>Caption</Label>
            <Input
              id={field("caption")}
              value={draft.caption}
              onChange={(e) => setDraft({ ...draft, caption: e.target.value })}
              {...invalid("caption")}
            />
            {message("caption")}
          </div>
          {grid(draft.table, (table) => setDraft({ ...draft, table }))}
        </>
      );
      break;
    case "figure":
      fields = (
        <>
          <div className="space-y-1.5">
            <Label htmlFor={field("figureType")}>Type</Label>
            <select
              id={field("figureType")}
              value={draft.figureType}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  figureType: FIGURE_TYPES.find((t) => t === e.target.value) ?? "chart",
                })
              }
              className={cn(fieldClass, "h-10 w-auto pr-8")}
            >
              {FIGURE_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </div>
          {text("alt", "Short description", draft.alt, (alt) => setDraft({ ...draft, alt }))}
          {text(
            "longDescription",
            "Full description",
            draft.longDescription,
            (longDescription) => setDraft({ ...draft, longDescription }),
            5,
          )}
          {draft.data ? (
            grid(draft.data, (data) => setDraft({ ...draft, data }))
          ) : (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setDraft({ ...draft, data: { header: ["", ""], rows: [["", ""]] } })}
            >
              <Plus aria-hidden="true" />
              Add the data behind the chart
            </Button>
          )}
        </>
      );
      break;
  }

  return (
    <form ref={form} onSubmit={submit} className="space-y-4" aria-label="Edit before accepting">
      {fields}
      <div className="flex flex-wrap gap-2 pt-1">
        <Button type="submit" variant="primary" disabled={saving}>
          {saving && (
            <LoaderCircle aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
          )}
          Save and accept
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

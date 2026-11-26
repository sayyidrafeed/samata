import { z } from "zod";

// Bounding boxes follow the Gemini spatial convention: [ymin, xmin, ymax, xmax], each 0-1000 relative to the page.
export const BBox = z.array(z.number().min(0).max(1000)).length(4);

export type BBox = z.infer<typeof BBox>;

export const DataTable = z.object({
  header: z.array(z.string()),
  rows: z.array(z.array(z.string())),
});

export type DataTable = z.infer<typeof DataTable>;

export const Heading = z.object({ kind: z.literal("heading"), text: z.string() });
export const Paragraph = z.object({ kind: z.literal("paragraph"), text: z.string() });

export const List = z.object({
  kind: z.literal("list"),
  ordered: z.boolean(),
  items: z.array(z.string()),
});

export const Table = z.object({
  kind: z.literal("table"),
  caption: z.string(),
  table: DataTable,
});

export const Figure = z.object({
  kind: z.literal("figure"),
  figureType: z.enum(["chart", "diagram", "photo", "decorative"]),
  alt: z.string(),
  longDescription: z.string(),
  data: DataTable.nullable(),
  unreadable: z.array(z.string()),
});

export const Content = z.discriminatedUnion("kind", [Heading, Paragraph, List, Table, Figure]);

export type Content = z.infer<typeof Content>;

export type Kind = Content["kind"];

export const ExtractedElement = z.object({ bbox: BBox, content: Content });

export type ExtractedElement = z.infer<typeof ExtractedElement>;

export const PageExtraction = z.object({ elements: z.array(ExtractedElement) });

export type PageExtraction = z.infer<typeof PageExtraction>;

export type CheckCode =
  | "invented-number"
  | "unverifiable-numbers"
  | "row-mismatch"
  | "missing-numbers"
  | "table-shape"
  | "table-cell"
  | "unreadable-value"
  | "no-text-layer";

// values holds the numbers a check is about, as written on the slide or in the draft, so the review can
// state the comparison plainly. Checks stored before it existed have none.
export type Check = {
  code: CheckCode;
  message: string;
  cells?: [number, number][];
  values?: string[];
};

export type Status = "draft" | "accepted" | "rejected";

export type Author = "ai" | "lecturer";

export type Element = {
  id: string;
  deckId: string;
  page: number;
  ord: number;
  bbox: BBox;
  status: Status;
  version: number;
  author: Author;
  content: Content;
  checks: Check[];
};

export type ElementVersion = {
  version: number;
  author: Author;
  content: Content;
  checks: Check[];
  createdAt: string;
};

export const ExportFormat = z.enum(["html", "md"]);

export type ExportFormat = z.infer<typeof ExportFormat>;

export const Profile = z.enum(["screen-reader", "simplified"]);

export type Profile = z.infer<typeof Profile>;

export const PROFILES = Profile.options;

export const ReportReason = z.enum([
  "wrong-number",
  "missing-info",
  "unclear-description",
  "formatting",
  "other",
]);

export type ReportReason = z.infer<typeof ReportReason>;

export const REPORT_REASONS = ReportReason.options;

export const StudentReportInput = z.object({
  profile: Profile,
  reason: ReportReason,
  note: z.string().trim().max(500).default(""),
});

export type StudentReportInput = z.infer<typeof StudentReportInput>;

export type ReportStatus = "open" | "resolved";

export type StudentReport = {
  id: number;
  deckId: string;
  elementId: string;
  profile: Profile;
  reason: ReportReason;
  note: string;
  status: ReportStatus;
  createdAt: string;
  resolvedAt: string | null;
};

export const ReviewAction = z.enum(["accept", "reject", "edit"]);

export type ReviewAction = z.infer<typeof ReviewAction>;

// Form posts carry only text fields; a file in a review form is a malformed request.
export const FormFields = z.record(z.string(), z.string());

export const MAX_PDF_MB = 50;

export const DeckUpload = z.object({
  title: z.string().trim().min(1).max(200),
  course: z.string().trim().min(1).max(120),
  // Browsers do not always send a type; the route checks the file really starts as a PDF.
  pdf: z.instanceof(File).refine((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name)),
});

export const DECK_STATES = ["processing", "ready", "failed"] as const;

export type DeckState = (typeof DECK_STATES)[number];

export type Deck = {
  id: string;
  title: string;
  course: string;
  pageCount: number;
  mode: "llm" | "fixture";
  model: string;
  state: DeckState;
  error: string | null;
};

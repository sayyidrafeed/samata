import { mkdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import type {
  Author,
  BBox,
  Check,
  Content,
  Deck,
  Element,
  Status,
  ReviewAction,
} from "./domain.ts";

const SCHEMA = `
create table if not exists decks (
  id text primary key,
  title text not null,
  course text not null,
  page_count int not null,
  mode text not null check (mode in ('llm', 'fixture')),
  model text not null,
  created_at timestamptz not null default now()
);
create table if not exists elements (
  id text primary key,
  deck_id text not null references decks(id) on delete cascade,
  page int not null,
  ord int not null,
  bbox jsonb not null,
  status text not null default 'draft' check (status in ('draft', 'accepted', 'rejected'))
);
create table if not exists element_versions (
  element_id text not null references elements(id) on delete cascade,
  version int not null,
  author text not null check (author in ('ai', 'lecturer')),
  content jsonb not null,
  checks jsonb not null,
  created_at timestamptz not null default now(),
  primary key (element_id, version)
);
create table if not exists review_events (
  id serial primary key,
  element_id text not null references elements(id) on delete cascade,
  action text not null check (action in ('accept', 'reject', 'edit')),
  version int not null,
  seconds_on_item real,
  at timestamptz not null default now()
);
`;

export type Db = PGlite;

export async function openDb(dataDir?: string): Promise<Db> {
  if (dataDir) await mkdir(dataDir, { recursive: true });
  const db = new PGlite(dataDir);
  await db.exec(SCHEMA);

  return db;
}

type DeckRow = {
  id: string;
  title: string;
  course: string;
  page_count: number;
  mode: Deck["mode"];
  model: string;
};

const toDeck = (r: DeckRow): Deck => ({
  id: r.id,
  title: r.title,
  course: r.course,
  pageCount: r.page_count,
  mode: r.mode,
  model: r.model,
});

export async function insertDeck(
  db: Db,
  deck: Deck,
  elements: {
    id: string;
    page: number;
    ord: number;
    bbox: BBox;
    content: Content;
    checks: Check[];
  }[],
) {
  await db.transaction(async (tx) => {
    await tx.query(
      "insert into decks (id, title, course, page_count, mode, model) values ($1, $2, $3, $4, $5, $6)",
      [deck.id, deck.title, deck.course, deck.pageCount, deck.mode, deck.model],
    );

    for (const el of elements) {
      await tx.query(
        "insert into elements (id, deck_id, page, ord, bbox) values ($1, $2, $3, $4, $5)",
        [el.id, deck.id, el.page, el.ord, JSON.stringify(el.bbox)],
      );
      await tx.query(
        "insert into element_versions (element_id, version, author, content, checks) values ($1, 1, 'ai', $2, $3)",
        [el.id, JSON.stringify(el.content), JSON.stringify(el.checks)],
      );
    }
  });
}

export async function listDecks(db: Db): Promise<Deck[]> {
  const { rows } = await db.query<DeckRow>("select * from decks order by created_at desc");

  return rows.map(toDeck);
}

export async function getDeck(db: Db, id: string): Promise<Deck | null> {
  const { rows } = await db.query<DeckRow>("select * from decks where id = $1", [id]);

  return rows[0] ? toDeck(rows[0]) : null;
}

type ElementRow = {
  id: string;
  deck_id: string;
  page: number;
  ord: number;
  bbox: BBox;
  status: Status;
  version: number;
  author: Author;
  content: Content;
  checks: Check[];
};

const ELEMENTS = `
select e.id, e.deck_id, e.page, e.ord, e.bbox, e.status, v.version, v.author, v.content, v.checks
from elements e
join lateral (
  select * from element_versions where element_id = e.id order by version desc limit 1
) v on true`;

const toElement = (r: ElementRow): Element => ({
  id: r.id,
  deckId: r.deck_id,
  page: r.page,
  ord: r.ord,
  bbox: r.bbox,
  status: r.status,
  version: r.version,
  author: r.author,
  content: r.content,
  checks: r.checks,
});

export async function deckElements(db: Db, deckId: string): Promise<Element[]> {
  const { rows } = await db.query<ElementRow>(
    `${ELEMENTS} where e.deck_id = $1 order by e.page, e.ord`,
    [deckId],
  );

  return rows.map(toElement);
}

export async function getElement(db: Db, id: string): Promise<Element | null> {
  const { rows } = await db.query<ElementRow>(`${ELEMENTS} where e.id = $1`, [id]);

  return rows[0] ? toElement(rows[0]) : null;
}

export async function review(
  db: Db,
  el: Element,
  action: ReviewAction,
  secondsOnItem: number | null,
  edited?: Content,
) {
  await db.transaction(async (tx) => {
    let version = el.version;

    if (action === "edit") {
      version = el.version + 1;
      await tx.query(
        "insert into element_versions (element_id, version, author, content, checks) values ($1, $2, 'lecturer', $3, '[]')",
        [el.id, version, JSON.stringify(edited)],
      );
    }

    await tx.query("update elements set status = $2 where id = $1", [
      el.id,
      action === "reject" ? "rejected" : "accepted",
    ]);
    await tx.query(
      "insert into review_events (element_id, action, version, seconds_on_item) values ($1, $2, $3, $4)",
      [el.id, action, version, secondsOnItem],
    );
  });
}

export async function reviewStats(db: Db, deckId: string) {
  const { rows } = await db.query<{ reviewed: number; median_seconds: number | null }>(
    `select count(*)::int as reviewed,
            percentile_cont(0.5) within group (order by r.seconds_on_item) as median_seconds
     from review_events r join elements e on e.id = r.element_id
     where e.deck_id = $1 and r.seconds_on_item is not null`,
    [deckId],
  );

  return rows[0]!;
}

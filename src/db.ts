import { SQL } from "bun";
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
alter table decks add column if not exists state text not null default 'ready'
  check (state in ('processing', 'ready', 'failed'));
alter table decks add column if not exists error text;
`;

// jsonb values go in as objects: each driver serializes them (a pre-stringified value would land as a JSON string in Postgres).
type Param = string | number | null | BBox | Content | Check[];

type Rows = <T>(text: string, params?: Param[]) => Promise<T[]>;

export type Db = {
  rows: Rows;
  transaction(work: (tx: { rows: Rows }) => Promise<void>): Promise<void>;
  close(): Promise<void>;
};

function pgliteDb(pg: PGlite): Db {
  const rows: Rows = async <T>(text: string, params?: Param[]) =>
    (await pg.query<T>(text, params)).rows;

  return {
    rows,
    transaction: async (work) => {
      await pg.transaction((tx) =>
        work({
          rows: async <T>(text: string, params?: Param[]) => (await tx.query<T>(text, params)).rows,
        }),
      );
    },
    close: () => pg.close(),
  };
}

function postgresDb(sql: SQL): Db {
  const rows: Rows = (text, params) => sql.unsafe(text, params);

  return {
    rows,
    transaction: async (work) => {
      await sql.begin((tx) => work({ rows: (text, params) => tx.unsafe(text, params) }));
    },
    close: () => sql.close(),
  };
}

// A postgres:// URL connects to a server (production); anything else is a PGlite folder, and no
// target is an in-memory PGlite (tests).
export async function openDb(target?: string): Promise<Db> {
  if (target && /^postgres(ql)?:\/\//.test(target)) {
    const sql = new SQL(target);

    await sql.unsafe(SCHEMA);

    return postgresDb(sql);
  }

  if (target) await mkdir(target, { recursive: true });

  const pg = new PGlite(target);

  await pg.exec(SCHEMA);

  return pgliteDb(pg);
}

type DeckRow = {
  id: string;
  title: string;
  course: string;
  page_count: number;
  mode: Deck["mode"];
  model: string;
  state: Deck["state"];
  error: string | null;
};

const toDeck = (r: DeckRow): Deck => ({
  id: r.id,
  title: r.title,
  course: r.course,
  pageCount: r.page_count,
  mode: r.mode,
  model: r.model,
  state: r.state,
  error: r.error,
});

export async function createDeck(db: Db, deck: Omit<Deck, "state" | "error">) {
  await db.rows(
    "insert into decks (id, title, course, page_count, mode, model, state) values ($1, $2, $3, $4, $5, $6, 'processing')",
    [deck.id, deck.title, deck.course, deck.pageCount, deck.mode, deck.model],
  );
}

export async function finishDeck(
  db: Db,
  deckId: string,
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
    for (const el of elements) {
      await tx.rows(
        "insert into elements (id, deck_id, page, ord, bbox) values ($1, $2, $3, $4, $5)",
        [el.id, deckId, el.page, el.ord, el.bbox],
      );
      await tx.rows(
        "insert into element_versions (element_id, version, author, content, checks) values ($1, 1, 'ai', $2, $3)",
        [el.id, el.content, el.checks],
      );
    }

    await tx.rows("update decks set state = 'ready' where id = $1", [deckId]);
  });
}

export async function failDeck(db: Db, deckId: string, error: string) {
  await db.rows("update decks set state = 'failed', error = $2 where id = $1", [deckId, error]);
}

// Conversions run inside the app process, so one still marked processing at startup died with the
// previous process. Assumes a single app instance.
export async function failInterruptedDecks(db: Db) {
  await db.rows(
    "update decks set state = 'failed', error = 'The server restarted during conversion. Upload the deck again.' where state = 'processing'",
  );
}

export async function listDecks(db: Db): Promise<Deck[]> {
  const rows = await db.rows<DeckRow>("select * from decks order by created_at desc");

  return rows.map(toDeck);
}

export async function getDeck(db: Db, id: string): Promise<Deck | null> {
  const rows = await db.rows<DeckRow>("select * from decks where id = $1", [id]);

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
  const rows = await db.rows<ElementRow>(
    `${ELEMENTS} where e.deck_id = $1 order by e.page, e.ord`,
    [deckId],
  );

  return rows.map(toElement);
}

export async function getElement(db: Db, id: string): Promise<Element | null> {
  const rows = await db.rows<ElementRow>(`${ELEMENTS} where e.id = $1`, [id]);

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
      await tx.rows(
        "insert into element_versions (element_id, version, author, content, checks) values ($1, $2, 'lecturer', $3, '[]')",
        [el.id, version, edited ?? null],
      );
    }

    await tx.rows("update elements set status = $2 where id = $1", [
      el.id,
      action === "reject" ? "rejected" : "accepted",
    ]);
    await tx.rows(
      "insert into review_events (element_id, action, version, seconds_on_item) values ($1, $2, $3, $4)",
      [el.id, action, version, secondsOnItem],
    );
  });
}

export async function reviewStats(db: Db, deckId: string) {
  const rows = await db.rows<{ reviewed: number; median_seconds: number | null }>(
    `select count(*)::int as reviewed,
            percentile_cont(0.5) within group (order by r.seconds_on_item) as median_seconds
     from review_events r join elements e on e.id = r.element_id
     where e.deck_id = $1 and r.seconds_on_item is not null`,
    [deckId],
  );

  return rows[0]!;
}

import { SQL } from "bun";
import { mkdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import type { BBox, Check, Content } from "../shared/domain.ts";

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
create table if not exists student_reports (
  id serial primary key,
  deck_id text not null references decks(id) on delete cascade,
  element_id text not null references elements(id) on delete cascade,
  profile text not null check (profile in ('screen-reader', 'simplified')),
  reason text not null check (reason in ('wrong-number', 'missing-info', 'unclear-description', 'formatting', 'other')),
  note text not null default '',
  status text not null default 'open' check (status in ('open', 'resolved')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create table if not exists profile_views (
  id serial primary key,
  deck_id text not null references decks(id) on delete cascade,
  profile text not null check (profile in ('screen-reader', 'simplified')),
  at timestamptz not null default now()
);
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

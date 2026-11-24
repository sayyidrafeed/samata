import { createFileRoute } from "@tanstack/react-router";
import { api } from "@/lib/api.ts";

export const Route = createFileRoute("/")({
  loader: async () => (await api.api.decks.$get()).json(),
  component: Decks,
});

function Decks() {
  const decks = Route.useLoaderData();

  return (
    <>
      <h1 className="mb-6 text-[1.625rem] font-bold">Decks</h1>
      {decks.length === 0 ? (
        <p className="text-muted-foreground">No decks yet.</p>
      ) : (
        <ul className="divide-y divide-border rounded-md border border-border bg-card">
          {decks.map((deck) => (
            <li key={deck.id} className="flex items-baseline justify-between gap-4 px-4 py-3">
              <span>
                <span className="font-bold">{deck.title}</span>{" "}
                <span className="text-muted-foreground">{deck.course}</span>
              </span>
              <span className="text-sm tabular-nums text-muted-foreground">
                {deck.released} of {deck.total} released
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

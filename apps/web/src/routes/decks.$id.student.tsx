import { Link, createFileRoute } from "@tanstack/react-router";
import { Hourglass } from "lucide-react";
import { ContentView } from "@/components/content.tsx";
import {
  PROFILE_NOTE,
  StudentShell,
  Verified,
  profileSearch,
} from "@/components/student-shell.tsx";
import { api, load } from "@/lib/api.ts";
import { usePage } from "@/lib/page.ts";
import { cn } from "@/lib/utils.ts";

export const Route = createFileRoute("/decks/$id/student")({
  validateSearch: profileSearch,
  loader: async ({ params }) =>
    load(await api.student.decks[":id"].$get({ param: { id: params.id } })),
  component: StudentDeck,
});

function StudentDeck() {
  const { deck, slides } = Route.useLoaderData();
  const { profile } = Route.useSearch();
  const simple = profile === "simplified";

  usePage(deck.title, "id");

  return (
    <StudentShell profile={profile}>
      <article className={cn(simple && "text-[1.1875rem] leading-relaxed")}>
        <h1 className="text-[2rem] leading-tight font-bold">{deck.title}</h1>
        {deck.ready ? (
          <>
            <p className="mt-2 text-ink-soft">{deck.course}</p>
            <div className="mt-4 space-y-2">
              <Verified>Semua isi yang tampil di sini sudah diperiksa dosen.</Verified>
              <p className="text-ink-soft">{PROFILE_NOTE[profile]}</p>
            </div>
            {slides.map((slide) => (
              <section
                key={slide.page}
                aria-labelledby={`s${slide.page}`}
                className="mt-12 space-y-5"
              >
                <h2
                  id={`s${slide.page}`}
                  className="border-b-2 border-ink pb-2 text-[1.375rem] font-bold"
                >
                  <span className="mr-2 font-mono text-base font-normal text-ink-soft">
                    Slide {slide.page}
                    {slide.title && <span className="sr-only">:</span>}
                  </span>
                  {slide.title}
                </h2>
                {slide.items.map((item) => (
                  <ContentView
                    key={item.id}
                    content={item.content}
                    view={profile}
                    imageSrc={`/decks/${deck.id}/crop/${item.id}.png`}
                  />
                ))}
                {slide.held > 0 && (
                  <p
                    role="note"
                    className="flex items-center gap-2 rounded-sm border border-dashed border-rule-strong px-4 py-3 text-ink-soft"
                  >
                    <Hourglass aria-hidden="true" className="size-4 shrink-0" />
                    {slide.held} bagian di slide ini masih menunggu verifikasi dosen.
                  </p>
                )}
              </section>
            ))}
          </>
        ) : (
          <>
            <p
              role="status"
              className="mt-6 rounded-md border border-dashed border-rule-strong px-5 py-6"
            >
              Materi ini belum siap. Dosen masih menyiapkannya.
            </p>
            <p className="mt-6">
              <Link to="/materi" search={{ profile }} className="font-bold text-green">
                Lihat materi lain yang sudah siap
              </Link>
            </p>
          </>
        )}
      </article>
    </StudentShell>
  );
}

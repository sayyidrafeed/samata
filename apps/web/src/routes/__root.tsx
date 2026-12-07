import { Link, Outlet, createRootRoute, useLocation, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { LecturerShell } from "@/components/brand.tsx";
import { StudentShell, isStudentPath } from "@/components/student-shell.tsx";
import { usePage } from "@/lib/page.ts";

export const Route = createRootRoute({
  component: Root,
  notFoundComponent: NotFoundPage,
  errorComponent: ({ error }) => (
    <ErrorPage message={error instanceof Error ? error.message : String(error)} />
  ),
});

// After a client-side navigation, a screen reader starts at the new page's heading, as on a full page load.
function useFocusOnNavigate() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;

      return;
    }

    const h1 = document.querySelector<HTMLElement>("main h1");

    if (h1) {
      h1.tabIndex = -1;
      h1.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }, [path]);
}

function Root() {
  useFocusOnNavigate();

  return <Outlet />;
}

function NotFoundPage() {
  const student = isStudentPath(useLocation().pathname);

  usePage(student ? "Halaman tidak ditemukan" : "Page not found", student ? "id" : "en");

  return student ? (
    <StudentShell>
      <h1 className="text-[2rem] leading-tight font-bold">Halaman tidak ditemukan</h1>
      <p className="mt-3">Alamat ini tidak mengarah ke materi mana pun.</p>
      <p className="mt-6">
        <Link
          to="/materi"
          search={{ profile: "screen-reader" }}
          className="font-semibold text-green"
        >
          Buka daftar materi
        </Link>
      </p>
    </StudentShell>
  ) : (
    <LecturerShell>
      <h1 className="text-[2rem] leading-tight font-bold">Page not found</h1>
      <p className="mt-3">This address does not lead to a deck or page.</p>
      <p className="mt-6">
        <Link to="/" className="font-semibold text-green">
          Back to your decks
        </Link>
      </p>
    </LecturerShell>
  );
}

function ErrorPage({ message }: { message: string }) {
  const student = isStudentPath(useLocation().pathname);

  usePage(student ? "Terjadi kesalahan" : "Something went wrong", student ? "id" : "en");

  const body = student ? (
    <>
      <h1 className="text-[2rem] leading-tight font-bold">Terjadi kesalahan</h1>
      <p className="mt-3">Halaman ini gagal dimuat. Muat ulang halaman, atau coba lagi nanti.</p>
    </>
  ) : (
    <>
      <h1 className="text-[2rem] leading-tight font-bold">Something went wrong</h1>
      <p className="mt-3">This page could not load. Reload it, or try again in a minute.</p>
      <p className="mt-2 text-sm text-ink-soft">{message}</p>
    </>
  );

  return student ? <StudentShell>{body}</StudentShell> : <LecturerShell>{body}</LecturerShell>;
}

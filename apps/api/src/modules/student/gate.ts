import type { Content, Deck, Element } from "../../shared/domain.ts";

export type StudentItem = { id: string; content: Content };

export type StudentSlide = {
  page: number;
  title: string | null;
  items: StudentItem[];
  held: number;
};

// The release gate lives here and nowhere else: only accepted elements reach a student.
export function releasedSlides(deck: Deck, elements: Element[]): StudentSlide[] {
  return Array.from({ length: deck.pageCount }, (_, i) => {
    const page = i + 1;
    const onPage = elements.filter((e) => e.page === page).sort((a, b) => a.ord - b.ord);
    const released = onPage.filter((e) => e.status === "accepted");
    const [first, ...rest] = released;
    const title = first?.content.kind === "heading" ? first.content.text : null;

    return {
      page,
      title,
      items: (title === null ? released : rest).map((e) => ({ id: e.id, content: e.content })),
      held: onPage.filter((e) => e.status === "draft").length,
    };
  });
}

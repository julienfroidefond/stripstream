// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { NormalizedBook } from "@/lib/providers/types";

const hoisted = vi.hoisted(() => ({
  replaceMock: vi.fn(),
  persistReadProgressMock: vi.fn(),
  anonymous: { value: false },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: hoisted.replaceMock, push: vi.fn(), prefetch: vi.fn() }),
}));

vi.mock("@/lib/reader/read-progress-client", () => ({
  persistReadProgress: hoisted.persistReadProgressMock,
}));

vi.mock("@/contexts/AnonymousContext", () => ({
  useAnonymous: () => ({ isAnonymous: hoisted.anonymous.value }),
}));

import { usePageNavigation } from "./usePageNavigation";

function makeBook(overrides: Partial<NormalizedBook> = {}): NormalizedBook {
  return {
    id: "book-1",
    libraryId: "lib-1",
    title: "Book 1",
    number: "1",
    seriesId: "series-1",
    seriesName: null,
    volume: 1,
    pageCount: 5,
    thumbnailUrl: "/api/komga/images/books/book-1/thumbnail",
    media: {
      pageUrlTemplate: "/api/komga/images/books/book-1/pages/{page}",
      thumbnailUrlTemplate: "/api/komga/images/books/book-1/pages/{page}/thumbnail",
    },
    readProgress: null,
    ...overrides,
  };
}

interface RenderOptions {
  book?: NormalizedBook;
  pages?: number[];
  isDoublePage?: boolean;
  shouldShowDoublePage?: (page: number) => boolean;
  nextBook?: NormalizedBook | null;
}

function renderNav(options: RenderOptions = {}) {
  const {
    book = makeBook(),
    pages = [1, 2, 3, 4, 5],
    isDoublePage = false,
    shouldShowDoublePage = () => false,
    nextBook = null,
  } = options;

  return renderHook(() =>
    usePageNavigation({ book, pages, isDoublePage, shouldShowDoublePage, nextBook })
  );
}

describe("usePageNavigation", () => {
  beforeEach(() => {
    vi.spyOn(console, "debug").mockImplementation(() => undefined);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    hoisted.anonymous.value = false;
    hoisted.replaceMock.mockReset();
    hoisted.persistReadProgressMock.mockReset();
    hoisted.persistReadProgressMock.mockResolvedValue({
      success: true,
      code: "OK",
      message: "",
    });
  });

  describe("initial page", () => {
    it("starts on the saved page", () => {
      const book = makeBook({
        readProgress: { page: 3, completed: false, lastReadAt: null },
      });

      const { result } = renderNav({ book });

      expect(result.current.currentPage).toBe(3);
    });

    it("starts on page 1 when there is no saved progress", () => {
      const { result } = renderNav();

      expect(result.current.currentPage).toBe(1);
    });

    it("clamps saved progress to the last page", () => {
      const book = makeBook({
        readProgress: { page: 99, completed: false, lastReadAt: null },
      });

      const { result } = renderNav({ book });

      expect(result.current.currentPage).toBe(5);
    });

    it("ignores saved progress in anonymous mode", () => {
      hoisted.anonymous.value = true;
      const book = makeBook({
        readProgress: { page: 4, completed: false, lastReadAt: null },
      });

      const { result } = renderNav({ book });

      expect(result.current.currentPage).toBe(1);
    });
  });

  describe("navigateToPage", () => {
    it("ignores out-of-bounds targets", () => {
      const { result } = renderNav();

      act(() => {
        result.current.navigateToPage(0);
        result.current.navigateToPage(6);
      });

      expect(result.current.currentPage).toBe(1);
      expect(hoisted.persistReadProgressMock).not.toHaveBeenCalled();
    });

    it("moves to a valid page and debounces the sync", async () => {
      const { result } = renderNav();

      act(() => {
        result.current.navigateToPage(3);
      });

      expect(result.current.currentPage).toBe(3);
      expect(hoisted.persistReadProgressMock).not.toHaveBeenCalled();

      await waitFor(() =>
        expect(hoisted.persistReadProgressMock).toHaveBeenCalledWith(
          "book-1",
          3,
          false,
          "series-1"
        )
      );
    });

    it("persists the last page immediately with completed=true", () => {
      const { result } = renderNav();

      act(() => {
        result.current.navigateToPage(5);
      });

      expect(hoisted.persistReadProgressMock).toHaveBeenCalledTimes(1);
      expect(hoisted.persistReadProgressMock).toHaveBeenCalledWith(
        "book-1",
        5,
        true,
        "series-1"
      );
    });
  });

  describe("progress session", () => {
    it("flushes the primed initial page on unmount", () => {
      const { unmount } = renderNav();

      unmount();

      expect(hoisted.persistReadProgressMock).toHaveBeenCalledWith(
        "book-1",
        1,
        false,
        "series-1"
      );
    });

    it("flushes the latest page on unmount before the debounce fires", () => {
      const { result, unmount } = renderNav();

      act(() => {
        result.current.navigateToPage(3);
      });
      unmount();

      expect(hoisted.persistReadProgressMock).toHaveBeenCalledTimes(1);
      expect(hoisted.persistReadProgressMock).toHaveBeenCalledWith(
        "book-1",
        3,
        false,
        "series-1"
      );
    });

    it("does not duplicate an immediate last-page write on unmount", () => {
      const { result, unmount } = renderNav();

      act(() => {
        result.current.navigateToPage(5);
      });
      expect(hoisted.persistReadProgressMock).toHaveBeenCalledTimes(1);

      unmount();
      expect(hoisted.persistReadProgressMock).toHaveBeenCalledTimes(1);
    });

    it("cancels a pending write when anonymous mode activates", () => {
      vi.useFakeTimers();
      try {
        const { result, rerender, unmount } = renderNav();

        act(() => {
          result.current.navigateToPage(3);
        });

        hoisted.anonymous.value = true;
        rerender();

        act(() => {
          vi.advanceTimersByTime(600);
        });
        unmount();

        expect(hoisted.persistReadProgressMock).not.toHaveBeenCalled();
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe("handleNextPage", () => {
    it("advances by one page in single-page mode", () => {
      const { result } = renderNav();

      act(() => {
        result.current.handleNextPage();
      });
      expect(result.current.currentPage).toBe(2);

      act(() => {
        result.current.handleNextPage();
      });
      expect(result.current.currentPage).toBe(3);
    });

    it("shows the end message on the last page without a next book", () => {
      const book = makeBook({
        readProgress: { page: 5, completed: true, lastReadAt: null },
      });
      const { result } = renderNav({ book });

      act(() => {
        result.current.handleNextPage();
      });

      expect(result.current.showEndMessage).toBe(true);
    });

    it("routes to the next book on the last page", () => {
      const book = makeBook({
        readProgress: { page: 5, completed: true, lastReadAt: null },
      });
      const { result } = renderNav({ book, nextBook: makeBook({ id: "book-2" }) });

      act(() => {
        result.current.handleNextPage();
      });

      expect(hoisted.replaceMock).toHaveBeenCalledWith("/books/book-2");
      expect(result.current.showEndMessage).toBe(false);
    });

    it("aligns an odd opening page on its spread in double page mode", () => {
      const { result } = renderNav({
        book: makeBook({ readProgress: { page: 3, completed: false } } as Partial<NormalizedBook>),
        isDoublePage: true,
        shouldShowDoublePage: (page) => page < 5,
      });

      // Reprise sur la page 3 : l'écran montre la paire 2-3, pas 3-4.
      expect(result.current.currentPage).toBe(2);
    });

    it("jumps two pages when double page is active", () => {
      // Prédicat réaliste : la couverture (page 1) est seule, puis 2-3, 4-5.
      const { result } = renderNav({
        pages: [1, 2, 3, 4, 5, 6, 7],
        isDoublePage: true,
        shouldShowDoublePage: (page) => page > 1 && page < 7,
      });

      act(() => {
        result.current.handleNextPage();
      });
      expect(result.current.currentPage).toBe(2);

      act(() => {
        result.current.handleNextPage();
      });
      expect(result.current.currentPage).toBe(4);
    });
  });

  describe("handlePreviousPage", () => {
    it("stays on page 1", () => {
      const { result } = renderNav();

      act(() => {
        result.current.handlePreviousPage();
      });

      expect(result.current.currentPage).toBe(1);
    });

    it("goes back two pages when double page is active", () => {
      const book = makeBook({
        readProgress: { page: 4, completed: false, lastReadAt: null },
      });
      const { result } = renderNav({
        book,
        isDoublePage: true,
        shouldShowDoublePage: () => true,
      });

      act(() => {
        result.current.handlePreviousPage();
      });

      expect(result.current.currentPage).toBe(2);
    });
  });

  describe("double page on an odd book", () => {
    const pages = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    const shouldShowDoublePage = (page: number) => page !== 1 && page < pages.length;

    it("completes the book when the final spread is reached", async () => {
      const book = makeBook({
        pageCount: 9,
        readProgress: { page: 6, completed: false, lastReadAt: null },
      });
      const { result } = renderNav({ book, pages, isDoublePage: true, shouldShowDoublePage });

      act(() => {
        result.current.handleNextPage();
      });

      expect(result.current.currentPage).toBe(8);
      await waitFor(() =>
        expect(hoisted.persistReadProgressMock).toHaveBeenCalledWith("book-1", 9, true, "series-1")
      );
    });

    it("ends the book on \"next\" from the final spread instead of showing the last page alone", async () => {
      const book = makeBook({
        pageCount: 9,
        readProgress: { page: 8, completed: false, lastReadAt: null },
      });
      const { result } = renderNav({ book, pages, isDoublePage: true, shouldShowDoublePage });

      act(() => {
        result.current.handleNextPage();
      });

      expect(result.current.currentPage).toBe(8);
      expect(result.current.showEndMessage).toBe(true);
      await waitFor(() =>
        expect(hoisted.persistReadProgressMock).toHaveBeenCalledWith("book-1", 9, true, "series-1")
      );
    });
  });

  describe("anonymous mode", () => {
    it("never syncs read progress", () => {
      hoisted.anonymous.value = true;
      const { result, unmount } = renderNav();

      act(() => {
        result.current.navigateToPage(4);
      });

      expect(hoisted.persistReadProgressMock).not.toHaveBeenCalled();

      unmount();
      expect(hoisted.persistReadProgressMock).not.toHaveBeenCalled();
    });
  });
});

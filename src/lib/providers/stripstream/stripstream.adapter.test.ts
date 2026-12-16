import { describe, expect, it } from "vitest";

import type {
  StripstreamBookDetails,
  StripstreamBookItem,
  StripstreamLibraryResponse,
  StripstreamReadingList,
  StripstreamReadingListDetail,
  StripstreamReadingListItem,
  StripstreamRecommendedSeriesItem,
  StripstreamRelatedSeriesItem,
  StripstreamSeriesItem,
} from "@/types/stripstream";

import { StripstreamAdapter } from "./stripstream.adapter";

const SENTINEL = "00000000-0000-0000-0000-000000000000";

function makeBookItem(overrides: Partial<StripstreamBookItem> = {}): StripstreamBookItem {
  return {
    id: "book-1",
    library_id: "lib-1",
    kind: "comic",
    title: "Book Title",
    updated_at: "2026-01-01T00:00:00Z",
    reading_status: "unread",
    volume_type: "volume",
    ...overrides,
  };
}

function makeBookDetails(
  overrides: Partial<StripstreamBookDetails> = {}
): StripstreamBookDetails {
  return {
    id: "book-1",
    library_id: "lib-1",
    kind: "comic",
    title: "Book Title",
    reading_status: "unread",
    volume_type: "volume",
    ...overrides,
  };
}

function makeSeriesItem(overrides: Partial<StripstreamSeriesItem> = {}): StripstreamSeriesItem {
  return {
    series_id: "series-1",
    name: "Series Name",
    book_count: 3,
    books_read_count: 1,
    first_book_id: "book-1",
    library_id: "lib-1",
    ...overrides,
  };
}

function makeRelated(overrides: Partial<StripstreamRelatedSeriesItem> = {}): StripstreamRelatedSeriesItem {
  return {
    series_id: "series-1",
    name: "Series Name",
    book_count: 3,
    books_read_count: 1,
    library_id: "lib-1",
    score: 0.9,
    match_reasons: ["same author"],
    first_book_id: "book-1",
    ...overrides,
  };
}

function makeReadingListItem(
  overrides: Partial<StripstreamReadingListItem> = {}
): StripstreamReadingListItem {
  return {
    id: "list-1",
    name: "List Name",
    cover_url: null,
    first_book_id: "book-1",
    library_id: "lib-1",
    library_name: "Library",
    position: 0,
    book_count: 3,
    books_read_count: 1,
    ...overrides,
  };
}

function makeReadingList(
  overrides: Partial<StripstreamReadingList> = {}
): StripstreamReadingList {
  return {
    id: "list-1",
    name: "Reading List",
    description: "  A curated list  ",
    series_count: 2,
    book_count: 8,
    books_read_count: 3,
    preview_covers: [],
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-02-01T00:00:00Z",
    ...overrides,
  };
}

function makeReadingListDetail(
  overrides: Partial<StripstreamReadingListDetail> = {}
): StripstreamReadingListDetail {
  return {
    id: "list-1",
    name: "Reading List",
    description: "A curated list",
    items: [makeReadingListItem()],
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-02-01T00:00:00Z",
    ...overrides,
  };
}

function makeRecommended(
  overrides: Partial<StripstreamRecommendedSeriesItem> = {}
): StripstreamRecommendedSeriesItem {
  return {
    series_id: "series-1",
    name: "Series Name",
    library_id: "lib-1",
    book_count: 3,
    score: 0.8,
    because_of: ["Another Series"],
    match_reasons: ["same genre"],
    description: null,
    authors: [],
    genres: [],
    ...overrides,
  };
}

describe("StripstreamAdapter.toNormalizedReadProgress", () => {
  it("returns null when there is no progress", () => {
    expect(StripstreamAdapter.toNormalizedReadProgress(null)).toBeNull();
  });

  it("maps status, page and last read date", () => {
    expect(
      StripstreamAdapter.toNormalizedReadProgress({
        status: "read",
        current_page: 20,
        last_read_at: "2026-02-01T00:00:00Z",
      })
    ).toEqual({ page: 20, completed: true, lastReadAt: "2026-02-01T00:00:00Z" });
  });

  it("defaults page and last read date to null", () => {
    expect(StripstreamAdapter.toNormalizedReadProgress({ status: "reading" })).toEqual({
      page: null,
      completed: false,
      lastReadAt: null,
    });
  });
});

describe("StripstreamAdapter.toNormalizedBook", () => {
  it("maps the core fields", () => {
    expect(StripstreamAdapter.toNormalizedBook(makeBookItem())).toMatchObject({
      id: "book-1",
      libraryId: "lib-1",
      title: "Book Title",
      number: null,
      seriesId: null,
      seriesName: null,
      volume: null,
      pageCount: 0,
      thumbnailUrl: "/api/stripstream/images/books/book-1/thumbnail",
      media: {
        pageUrlTemplate: "/api/stripstream/images/books/book-1/pages/{page}",
        thumbnailUrlTemplate: "/api/stripstream/images/books/book-1/pages/{page}",
      },
      downloadUrl: "/api/stripstream/books/book-1/file",
      readProgress: null,
      volumeType: "volume",
    });
  });

  it("stringifies a numeric volume and keeps volume 0", () => {
    expect(StripstreamAdapter.toNormalizedBook(makeBookItem({ volume: 2 })).number).toBe("2");
    expect(StripstreamAdapter.toNormalizedBook(makeBookItem({ volume: 0 })).number).toBe("0");
  });

  it("keeps the series id and the series name separate", () => {
    const withId = StripstreamAdapter.toNormalizedBook(
      makeBookItem({ series_id: "uuid-1", series: "Name" })
    );
    expect(withId.seriesId).toBe("uuid-1");
    expect(withId.seriesName).toBe("Name");

    const nameOnly = StripstreamAdapter.toNormalizedBook(
      makeBookItem({ series: "Name" })
    );
    expect(nameOnly.seriesId).toBeNull();
    expect(nameOnly.seriesName).toBe("Name");

    const absent = StripstreamAdapter.toNormalizedBook(makeBookItem());
    expect(absent.seriesId).toBeNull();
    expect(absent.seriesName).toBeNull();
  });

  it("returns null progress for an unread book with no page", () => {
    expect(StripstreamAdapter.toNormalizedBook(makeBookItem()).readProgress).toBeNull();
  });

  it("builds progress once a page is recorded", () => {
    expect(
      StripstreamAdapter.toNormalizedBook(
        makeBookItem({ reading_status: "reading", reading_current_page: 5 })
      ).readProgress
    ).toEqual({ page: 5, completed: false, lastReadAt: null });
  });

  it("marks a read book as completed", () => {
    expect(
      StripstreamAdapter.toNormalizedBook(
        makeBookItem({ reading_status: "read", reading_current_page: 9 })
      ).readProgress
    ).toEqual({ page: 9, completed: true, lastReadAt: null });
  });

  it("trims the list summary and nulls out whitespace-only summaries", () => {
    expect(
      StripstreamAdapter.toNormalizedBook(makeBookItem({ summary: "  hi  " })).summary
    ).toBe("hi");
    expect(
      StripstreamAdapter.toNormalizedBook(makeBookItem({ summary: "   " })).summary
    ).toBeNull();
    expect(StripstreamAdapter.toNormalizedBook(makeBookItem()).summary).toBeNull();
  });
});

describe("StripstreamAdapter.toNormalizedBookDetails", () => {
  it("prefers series_id over the series name", () => {
    const details = makeBookDetails({ series_id: "uuid-1", series: "Name" });
    const normalized = StripstreamAdapter.toNormalizedBookDetails(details);
    expect(normalized.seriesId).toBe("uuid-1");
    expect(normalized.seriesName).toBe("Name");
    expect(normalized.media).toEqual({
      pageUrlTemplate: "/api/stripstream/images/books/book-1/pages/{page}",
      thumbnailUrlTemplate: "/api/stripstream/images/books/book-1/pages/{page}",
    });
  });

  it("keeps a name-only payload out of seriesId", () => {
    const normalized = StripstreamAdapter.toNormalizedBookDetails(
      makeBookDetails({ series: "Name" })
    );
    expect(normalized.seriesId).toBeNull();
    expect(normalized.seriesName).toBe("Name");
  });

  it("trims the summary and nulls out whitespace-only summaries", () => {
    expect(
      StripstreamAdapter.toNormalizedBookDetails(makeBookDetails({ summary: "  hi  " })).summary
    ).toBe("hi");
    expect(
      StripstreamAdapter.toNormalizedBookDetails(makeBookDetails({ summary: "   " })).summary
    ).toBeNull();
  });

  it("returns null progress for an unread book with no page", () => {
    expect(
      StripstreamAdapter.toNormalizedBookDetails(makeBookDetails()).readProgress
    ).toBeNull();
  });
});

describe("StripstreamAdapter.toNormalizedSeries", () => {
  it("maps the series metadata", () => {
    const normalized = StripstreamAdapter.toNormalizedSeries(
      makeSeriesItem({
        description: "  Description  ",
        authors: ["Auteur"],
        genres: ["Action"],
        start_year: 2010,
        min_age: 12,
        missing_count: 2,
        series_status: "ONGOING",
        community_score: 4,
        user_rating: 8,
        last_read_at: "2026-02-01T00:00:00Z",
        shelved_at: "2026-03-01T00:00:00Z",
      })
    );

    expect(normalized).toMatchObject({
      id: "series-1",
      name: "Series Name",
      bookCount: 3,
      booksReadCount: 1,
      lastReadAt: "2026-02-01T00:00:00Z",
      libraryId: "lib-1",
      thumbnailUrl: "/api/stripstream/images/books/book-1/thumbnail",
      summary: "Description",
      authors: [{ name: "Auteur", role: "" }],
      genres: ["Action"],
      tags: [],
      createdAt: null,
      startYear: 2010,
      ageRating: 12,
      missingCount: 2,
      seriesStatus: "ONGOING",
      communityScore: 4,
      userRating: 8,
      shelvedAt: "2026-03-01T00:00:00Z",
    });
  });

  it("defaults lastReadAt to null when the API omits it", () => {
    expect(StripstreamAdapter.toNormalizedSeries(makeSeriesItem()).lastReadAt).toBeNull();
  });

  it("defaults ageRating to null when min_age is unknown", () => {
    expect(StripstreamAdapter.toNormalizedSeries(makeSeriesItem()).ageRating).toBeNull();
  });

  it("defaults shelvedAt to null when the series is not shelved", () => {
    expect(StripstreamAdapter.toNormalizedSeries(makeSeriesItem()).shelvedAt).toBeNull();
  });

  it("falls back to the cover URL when the first book id is missing", () => {
    expect(
      StripstreamAdapter.toNormalizedSeries(
        makeSeriesItem({ first_book_id: null, cover_url: "cover.jpg" })
      ).thumbnailUrl
    ).toBe("cover.jpg");
  });

  it("falls back to the cover URL for the sentinel first-book UUID", () => {
    expect(
      StripstreamAdapter.toNormalizedSeries(
        makeSeriesItem({ first_book_id: SENTINEL, cover_url: "cover.jpg" })
      ).thumbnailUrl
    ).toBe("cover.jpg");
  });

  it("uses an empty string when neither id nor cover is available", () => {
    expect(
      StripstreamAdapter.toNormalizedSeries(
        makeSeriesItem({ first_book_id: null, cover_url: null })
      ).thumbnailUrl
    ).toBe("");
  });
});

describe("StripstreamAdapter.toNormalizedRelatedSeries", () => {
  it("maps the related series with its match reasons", () => {
    expect(StripstreamAdapter.toNormalizedRelatedSeries(makeRelated())).toMatchObject({
      id: "series-1",
      name: "Series Name",
      bookCount: 3,
      booksReadCount: 1,
      libraryId: "lib-1",
      thumbnailUrl: "/api/stripstream/images/books/book-1/thumbnail",
      summary: null,
      authors: [],
      genres: [],
      matchReasons: ["same author"],
    });
  });

  it("falls back to the cover URL for the sentinel first-book UUID", () => {
    expect(
      StripstreamAdapter.toNormalizedRelatedSeries(
        makeRelated({ first_book_id: SENTINEL, cover_url: "cover.jpg" })
      ).thumbnailUrl
    ).toBe("cover.jpg");
  });
});

describe("StripstreamAdapter.toNormalizedReadingListSeries", () => {
  it("uses the list item id and nulls metadata it does not carry", () => {
    expect(StripstreamAdapter.toNormalizedReadingListSeries(makeReadingListItem())).toMatchObject({
      id: "list-1",
      name: "List Name",
      bookCount: 3,
      booksReadCount: 1,
      libraryId: "lib-1",
      thumbnailUrl: "/api/stripstream/images/books/book-1/thumbnail",
      summary: null,
      seriesStatus: null,
      tags: [],
    });
  });

  it("falls back to the cover URL when the first book id is missing", () => {
    expect(
      StripstreamAdapter.toNormalizedReadingListSeries(
        makeReadingListItem({ first_book_id: null, cover_url: "cover.jpg" })
      ).thumbnailUrl
    ).toBe("cover.jpg");
  });
});

describe("StripstreamAdapter.toNormalizedRecommendedSeries", () => {
  it("maps the recommendation and reports zero books read", () => {
    expect(
      StripstreamAdapter.toNormalizedRecommendedSeries(
        makeRecommended({
          description: "  Desc  ",
          authors: ["Auteur"],
          genres: ["Drama"],
        })
      )
    ).toMatchObject({
      id: "series-1",
      name: "Series Name",
      bookCount: 3,
      booksReadCount: 0,
      libraryId: "lib-1",
      summary: "Desc",
      authors: [{ name: "Auteur", role: "" }],
      genres: ["Drama"],
      matchReasons: ["same genre"],
      becauseOf: ["Another Series"],
    });
  });

  it("falls back to the cover URL for the sentinel first-book UUID", () => {
    expect(
      StripstreamAdapter.toNormalizedRecommendedSeries(
        makeRecommended({ first_book_id: SENTINEL, cover_url: "cover.jpg" })
      ).thumbnailUrl
    ).toBe("cover.jpg");
  });
});

describe("StripstreamAdapter.resolveReadingListPreviewCover", () => {
  it("routes a book UUID through the thumbnail proxy", () => {
    expect(
      StripstreamAdapter.resolveReadingListPreviewCover("2b7c1c3e-5b0f-4a3e-9d0e-1f2a3b4c5d6e")
    ).toBe("/api/stripstream/images/books/2b7c1c3e-5b0f-4a3e-9d0e-1f2a3b4c5d6e/thumbnail");
  });

  it("keeps the raw cover URL of a series without a book", () => {
    expect(
      StripstreamAdapter.resolveReadingListPreviewCover("https://covers.example/series.jpg")
    ).toBe("https://covers.example/series.jpg");
  });

  it("returns an empty string for missing or sentinel covers", () => {
    expect(StripstreamAdapter.resolveReadingListPreviewCover(null)).toBe("");
    expect(StripstreamAdapter.resolveReadingListPreviewCover(SENTINEL)).toBe("");
  });
});

describe("StripstreamAdapter.toNormalizedReadingList", () => {
  const bookId = "2b7c1c3e-5b0f-4a3e-9d0e-1f2a3b4c5d6e";
  const bookCover = `/api/stripstream/images/books/${bookId}/thumbnail`;
  const rawCover = "https://covers.example/series.jpg";

  it("maps the list fields and resolves preview covers", () => {
    expect(
      StripstreamAdapter.toNormalizedReadingList(
        makeReadingList({
          preview_covers: [bookId, bookId, rawCover, SENTINEL],
        })
      )
    ).toEqual({
      id: "list-1",
      name: "Reading List",
      description: "A curated list",
      seriesCount: 2,
      bookCount: 8,
      booksReadCount: 3,
      previewCovers: [bookCover, rawCover],
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-02-01T00:00:00Z",
    });
  });

  it("normalizes an empty description to null", () => {
    expect(
      StripstreamAdapter.toNormalizedReadingList(
        makeReadingList({ description: "   " })
      ).description
    ).toBeNull();
  });
});

describe("StripstreamAdapter.toNormalizedReadingListDetail", () => {
  it("maps the detail and its items to normalized series", () => {
    expect(
      StripstreamAdapter.toNormalizedReadingListDetail(makeReadingListDetail())
    ).toEqual({
      id: "list-1",
      name: "Reading List",
      description: "A curated list",
      items: [
        {
          id: "list-1",
          name: "List Name",
          bookCount: 3,
          booksReadCount: 1,
          thumbnailUrl: "/api/stripstream/images/books/book-1/thumbnail",
          libraryId: "lib-1",
          summary: null,
          authors: [],
          genres: [],
          tags: [],
          createdAt: null,
          missingCount: null,
          seriesStatus: null,
        },
      ],
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-02-01T00:00:00Z",
    });
  });
});

describe("StripstreamAdapter.toNormalizedLibrary", () => {
  it("maps the library fields", () => {
    const library: StripstreamLibraryResponse = {
      id: "lib-1",
      name: "Library",
      root_path: "/root",
      enabled: true,
      book_count: 10,
      monitor_enabled: false,
      scan_mode: "auto",
      watcher_enabled: true,
    };
    expect(StripstreamAdapter.toNormalizedLibrary(library)).toEqual({
      id: "lib-1",
      name: "Library",
      bookCount: 10,
    });
  });
});

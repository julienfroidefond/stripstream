import type { Page } from "./pagination";

export type ProviderType = "komga" | "stripstream";

export interface NormalizedReadProgress {
  page: number | null;
  completed: boolean;
  lastReadAt: string | null;
}

export interface NormalizedLibrary {
  id: string;
  name: string;
  bookCount: number;
  /** Books the current user has finished in this library. Optional: providers that cannot supply it omit it. */
  booksReadCount?: number;
}

export interface NormalizedLibraryReadingStats {
  id: string;
  name: string;
  bookCount: number;
  booksReadCount: number;
}

export interface NormalizedReadingStats {
  totalSeries: number;
  totalBooks: number;
  booksRead: number;
  booksInProgress: number;
  booksUnread: number;
  libraries: NormalizedLibraryReadingStats[];
}

export interface NormalizedSeries {
  id: string;
  name: string;
  bookCount: number;
  booksReadCount: number;
  /** Latest reading activity across the series' books (Stripstream only). */
  lastReadAt?: string | null;
  thumbnailUrl: string;
  libraryId?: string;
  // Optional metadata (Komga-rich, Stripstream-sparse)
  summary?: string | null;
  authors?: Array<{ name: string; role: string }>;
  genres?: string[];
  tags?: string[];
  createdAt?: string | null;
  startYear?: number | null;
  /** Recommended minimum age (Komga `metadata.ageRating` or Librarian `min_age`); `0` means all ages. */
  ageRating?: number | null;
  missingCount?: number | null;
  seriesStatus?: string | null;
  matchReasons?: string[];
  /** For recommendations: names of recently-read series that triggered this recommendation. */
  becauseOf?: string[];
  /**
   * Aggregate community rating on the API-native 0-5 scale (Stripstream only).
   * Rendered as /10 on cards via `communityScoreToTen` to match the series page.
   */
  communityScore?: number | null;
  /** Current user's own half-star rating (1-10), null when unrated (Stripstream only). */
  userRating?: number | null;
  /** When the current user put this series aside (Stripstream only). */
  shelvedAt?: string | null;
}

/**
 * A reading list as shown on the home row and the dedicated page. Preview
 * covers are resolved to displayable URLs by the provider adapter.
 */
export interface NormalizedReadingList {
  id: string;
  name: string;
  description: string | null;
  seriesCount: number;
  /** Total books across every series in the list. */
  bookCount: number;
  /** Books read by the current user across the list. */
  booksReadCount: number;
  previewCovers: string[];
  createdAt: string;
  updatedAt: string;
}

/**
 * A reading list detail. The items are already normalized series, so the
 * client never has to know which backend produced the list.
 */
export interface NormalizedReadingListDetail {
  id: string;
  name: string;
  description: string | null;
  items: NormalizedSeries[];
  createdAt: string;
  updatedAt: string;
}

/**
 * Local proxy URL templates for one book's media. `{page}` is replaced by a
 * 1-based page number, so the reader never derives URLs from `thumbnailUrl`.
 */
export interface NormalizedBookMedia {
  /** Full-page image template. */
  pageUrlTemplate: string;
  /** Page-thumbnail image template. */
  thumbnailUrlTemplate: string;
}

export interface NormalizedBook {
  id: string;
  libraryId: string;
  title: string;
  number: string | null;
  /**
   * Provider series id, or `null` when the endpoint omits it. Never a title.
   */
  seriesId: string | null;
  /**
   * Series title, used only when `seriesId` is absent (name-only endpoints).
   */
  seriesName: string | null;
  volume: number | null;
  pageCount: number;
  thumbnailUrl: string;
  /** Reader media contract; provider adapters own the route shape. */
  media: NormalizedBookMedia;
  /**
   * Local proxy URL that streams the original source file (CBZ/CBR/PDF/EPUB).
   * Built by each provider adapter, exactly like `thumbnailUrl`, so the UI never
   * needs to know which backend is active.
   */
  downloadUrl?: string;
  readProgress: NormalizedReadProgress | null;
  volumeType?: string | null;
  /** Optional per-book summary (Komga-rich, Stripstream usually absent). */
  summary?: string | null;
}

export interface NormalizedMissingBook {
  title: string;
  volumeNumber: number;
  coverUrl: string | null;
}

/**
 * Reference to the series that owns a book.
 *
 * `id` is the provider series id and is authoritative when present. `name` is
 * a display fallback for endpoints that only expose the series title; it is
 * never treated as an id.
 */
export interface SeriesRef {
  id: string | null;
  name: string | null;
}

export interface NormalizedProviderRating {
  provider: string;
  rating: number;
  ratingScale: number;
  ratingCount: number | null;
}

export interface NormalizedSeriesRating {
  /** User rating on the 1-10 half-star scale, or null if unrated. */
  userRating: number | null;
  /** Aggregate ratings from linked metadata providers (AniList, MangaDex, …), read-only. */
  providerRatings: NormalizedProviderRating[];
}

export interface NormalizedSearchResult {
  id: string;
  title: string;
  /** Series name for book results. Never an id. */
  seriesTitle?: string | null;
  href: string;
  coverUrl: string;
  type: "series" | "book";
  bookCount?: number;
}

/** Une page de séries, paginée par numéro (1-based) — voir `pagination.ts`. */
export type NormalizedSeriesPage = Page<NormalizedSeries>;

/** Une page de tomes, paginée par numéro (1-based) — voir `pagination.ts`. */
export type NormalizedBooksPage = Page<NormalizedBook>;

/**
 * Lifecycle of a library scan as reported by the backend.
 *
 * `unavailable` is the honest answer when the provider exposes no way to follow
 * the scan: the UI must not invent a completion.
 */
export type ScanState = "running" | "completed" | "failed" | "cancelled" | "unavailable";

/** Result of starting a library scan. */
export interface ScanStartResult {
  /** Backend job id when the provider can report progress, otherwise null. */
  jobId: string | null;
  /** True when `getScanStatus` can follow the scan started by this call. */
  progressSupported: boolean;
}

export interface ScanStatus {
  state: ScanState;
  /** Completion percentage (0-100) when the backend exposes it. */
  progressPercent?: number;
  processedFiles?: number;
  totalFiles?: number;
  /** Backend-provided failure message, when available. */
  error?: string;
}

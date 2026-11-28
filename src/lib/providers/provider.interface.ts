import type { ErrorCode } from "@/constants/errorCodes";
import type {
  NormalizedLibrary,
  NormalizedSeries,
  NormalizedBook,
  NormalizedReadProgress,
  NormalizedSearchResult,
  NormalizedSeriesPage,
  NormalizedBooksPage,
  NormalizedMissingBook,
  NormalizedSeriesRating,
  NormalizedReadingStats,
  NormalizedReadingList,
  NormalizedReadingListDetail,
  ScanStartResult,
  ScanStatus,
} from "./types";
import type { HomePrimaryData } from "@/types/home";

export interface BookListFilter {
  libraryId?: string;
  seriesId?: string;
  /** Numéro de page, à partir de 1 (défaut 1). */
  page?: number;
  limit?: number;
  unreadOnly?: boolean;
}

/**
 * Le contrat que tout backend doit satisfaire : le catalogue, la progression
 * de lecture et les surfaces accueil/admin communes. Les fonctionnalités
 * optionnelles sont déclarées dans `IMediaProvider.capabilities`, jamais
 * simulées par un résultat vide ou une exception « non supporté ».
 */
export interface MediaProviderCore {
  // ── Collections ─────────────────────────────────────────────────────────
  getLibraries(): Promise<NormalizedLibrary[]>;
  getLibraryById(libraryId: string): Promise<NormalizedLibrary | null>;

  /** `page` est 1-based (défaut 1). */
  getSeries(libraryId: string, page?: number, limit?: number, unreadOnly?: boolean, search?: string, sort?: string, hasMissing?: boolean): Promise<NormalizedSeriesPage>;
  getSeriesById(seriesId: string): Promise<NormalizedSeries | null>;

  getBooks(filter: BookListFilter): Promise<NormalizedBooksPage>;
  getBook(bookId: string): Promise<NormalizedBook>;
  getNextBook(bookId: string): Promise<NormalizedBook | null>;

  // ── Home ─────────────────────────────────────────────────────────────────
  getHomeContinueReadingData(limit?: number): Promise<Pick<HomePrimaryData, "ongoingBooks" | "onDeck">>;
  getHomeOngoingSeries(limit?: number): Promise<NormalizedSeries[]>;
  getHomeLatestSeries(limit?: number): Promise<NormalizedSeries[]>;
  getHomeRecentlyRead(limit?: number): Promise<NormalizedBook[]>;

  // ── Read progress ────────────────────────────────────────────────────────
  getReadProgress(bookId: string): Promise<NormalizedReadProgress | null>;
  saveReadProgress(bookId: string, page: number | null, completed: boolean): Promise<void>;
  resetReadProgress(bookId: string): Promise<void>;

  // ── Admin / utility ──────────────────────────────────────────────────────
  scanLibrary(libraryId: string): Promise<ScanStartResult>;
  /** Follow a scan started by `scanLibrary`; returns `unavailable` when the backend cannot report it. */
  getScanStatus(libraryId: string, jobId?: string | null): Promise<ScanStatus>;
  getRandomBook(libraryIds?: string[]): Promise<string | null>;

  // ── Reading statistics (active connection) ───────────────────────────────
  getReadingStats(): Promise<NormalizedReadingStats>;

  // ── Connection ───────────────────────────────────────────────────────────
  /**
   * Sonde la connexion. Un échec porte le code du catalogue de l'erreur
   * provider (`KOMGA_UNAUTHORIZED`, `STRIPSTREAM_NOT_FOUND`…) quand il existe.
   */
  testConnection(): Promise<{ ok: boolean; error?: string; code?: ErrorCode; libraryCount?: number }>;

  // ── URL builder (returns a local proxy URL) ───────────────────────────────
  getBookThumbnailUrl(bookId: string): string;
}

/** Listes de séries éditoriales et ordonnées. Stripstream uniquement aujourd'hui. */
export interface ReadingListsCapability {
  getReadingLists(): Promise<NormalizedReadingList[]>;
  getReadingListDetail(id: string): Promise<NormalizedReadingListDetail | null>;
}

/** Recherche plein texte sur les séries et les tomes. */
export interface SearchCapability {
  search(query: string, limit?: number): Promise<NormalizedSearchResult[]>;
}

/** Notes par série et agrégat du provider. Stripstream uniquement aujourd'hui. */
export interface RatingsCapability {
  /**
   * Séries entièrement lues par l'utilisateur, toutes bibliothèques confondues.
   * Fournit la matière de la page « Mes notes ». Même contrat de page que le
   * cœur (`page` 1-based) ; le service borne le nombre de pages parcourues.
   */
  getReadSeries(page?: number, limit?: number): Promise<NormalizedSeriesPage>;
  getSeriesRating(seriesId: string): Promise<NormalizedSeriesRating | null>;
  setSeriesRating(seriesId: string, rating: number): Promise<void>;
  deleteSeriesRating(seriesId: string): Promise<void>;
}

/** La « mise de côté » du lecteur. Stripstream uniquement aujourd'hui. */
export interface ShelfCapability {
  getShelvedSeries(limit?: number): Promise<NormalizedSeries[]>;
  isShelved(seriesId: string): Promise<boolean>;
  shelveSeries(seriesId: string): Promise<void>;
  unshelveSeries(seriesId: string): Promise<void>;
}

/** Tomes manquants détectés dans la séquence d'une série. Stripstream uniquement aujourd'hui. */
export interface MissingBooksCapability {
  getMissingBooks(seriesId: string): Promise<NormalizedMissingBook[]>;
}

/** Séries liées et recommandées. Stripstream uniquement aujourd'hui. */
export interface DiscoveryCapability {
  getRelatedSeries(seriesId: string, limit?: number): Promise<NormalizedSeries[]>;
  getRecommendations(limit?: number): Promise<NormalizedSeries[]>;
}

/**
 * Nouveaux tomes des séries déjà commencées par le lecteur.
 * Stripstream uniquement aujourd'hui.
 */
export interface NewInSeriesCapability {
  /**
   * Livres non lus ajoutés aux séries où le lecteur a terminé au moins un
   * tome, du plus récent ajout au plus ancien.
   */
  getNewInSeries(limit?: number): Promise<NormalizedBook[]>;
}

/**
 * Favoris stockés par le backend. Un backend sans cette capacité les garde
 * dans le stockage local de l'application (Komga).
 */
export interface FavoritesCapability {
  getFavorites(): Promise<NormalizedSeries[]>;
  isFavorite(seriesId: string): Promise<boolean>;
  addToFavorites(seriesId: string): Promise<void>;
  removeFromFavorites(seriesId: string): Promise<void>;
}

/**
 * Les fonctionnalités optionnelles qu'un backend implémente. `null` est une
 * absence explicite : l'appelant masque la fonctionnalité ou retombe sur son
 * stockage local, sans jamais déduire le support du type de connexion.
 */
export interface ProviderCapabilities {
  readonly readingLists: ReadingListsCapability | null;
  readonly search: SearchCapability | null;
  readonly ratings: RatingsCapability | null;
  readonly shelf: ShelfCapability | null;
  readonly missingBooks: MissingBooksCapability | null;
  readonly discovery: DiscoveryCapability | null;
  readonly newInSeries: NewInSeriesCapability | null;
  readonly favorites: FavoritesCapability | null;
}

export type ProviderCapabilityKey = keyof ProviderCapabilities;

/** Forme stable pour les adaptateurs et les tests : tout est absent par défaut. */
export function createProviderCapabilities(
  overrides: Partial<ProviderCapabilities> = {}
): ProviderCapabilities {
  return {
    readingLists: null,
    search: null,
    ratings: null,
    shelf: null,
    missingBooks: null,
    discovery: null,
    newInSeries: null,
    favorites: null,
    ...overrides,
  };
}

export interface IMediaProvider extends MediaProviderCore {
  readonly capabilities: ProviderCapabilities;
}

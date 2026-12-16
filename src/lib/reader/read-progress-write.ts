import { invalidateReadProgress } from "@/lib/cache/invalidation";
import { ERROR_CODES } from "@/constants/errorCodes";
import { runProviderAction, type ActionResult } from "@/lib/actions/action-runner";

/**
 * Enregistre la progression d'un livre via le provider actif et invalide les
 * caches de lecture. Partagé entre l'action serveur `updateReadProgress`
 * (marquage hors lecteur) et la route stable `/api/reader/progress`, que le
 * lecteur ouvert appelle pour survivre à un redéploiement (ADR 0034).
 */
export async function writeReadProgress(
  bookId: string,
  page: number,
  completed: boolean = false,
  seriesId?: string | null
): Promise<ActionResult> {
  return runProviderAction({
    name: "updateReadProgress",
    fallbackCode: ERROR_CODES.BOOK.PROGRESS_UPDATE_ERROR,
    fallbackMessage: "Erreur lors de la mise à jour",
    logContext: { bookId, page, completed, seriesId },
    skipAnonymous: { message: "Progression ignorée en mode anonyme" },
    invalidate: () => invalidateReadProgress(seriesId),
    execute: async ({ provider }) => {
      await provider.saveReadProgress(bookId, page, completed);
      return { message: "Progression mise à jour" };
    },
  });
}

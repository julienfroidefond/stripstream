import { useCallback, useEffect, useState } from "react";
import logger from "@/lib/logger";
import type { NormalizedBook } from "@/lib/providers/types";
import { persistReadProgress } from "@/lib/reader/read-progress-client";
import { useToast } from "@/components/ui/use-toast";
import { ERROR_CODES } from "@/constants/errorCodes";
import { useAnonymous } from "@/contexts/AnonymousContext";
import { useTranslate } from "@/hooks/useTranslate";
import { ReadProgressSession } from "@/lib/reader/read-progress-session";

interface UseReadProgressSessionOptions {
  book: NormalizedBook;
  totalPages: number;
  initialPage: number;
}

/**
 * Binds a book session to the reader progress policy. The session is created
 * once per mounted reader; target updates and the anonymous gate are forwarded
 * without recreating its pending timer or cursor.
 */
export function useReadProgressSession({
  book,
  totalPages,
  initialPage,
}: UseReadProgressSessionOptions): ReadProgressSession {
  const { isAnonymous } = useAnonymous();
  const { toast } = useToast();
  const { t } = useTranslate();
  const showSaveError = useCallback(
    (code: string) => {
      toast({
        variant: "destructive",
        title: t("common.error"),
        description: t(`errors.${code}`),
      });
    },
    [t, toast]
  );

  const [session] = useState(
    () =>
      new ReadProgressSession({
        bookId: book.id,
        seriesId: book.seriesId,
        totalPages,
        initialPage,
        anonymous: isAnonymous,
        persist: async (update) => {
          try {
            const result = await persistReadProgress(
              update.bookId,
              update.page,
              update.completed,
              update.seriesId
            );
            if (!result.success) {
              logger.error(
                { bookId: update.bookId, page: update.page, code: result.code },
                "reader/progress: sync failed"
              );
              showSaveError(result.code);
            }
          } catch (error) {
            logger.error(
              { bookId: update.bookId, page: update.page, err: error },
              "reader/progress: sync error"
            );
            showSaveError(ERROR_CODES.BOOK.PROGRESS_UPDATE_ERROR);
          }
        },
      })
  );

  useEffect(() => {
    session.updateTarget({
      bookId: book.id,
      seriesId: book.seriesId,
      totalPages,
    });
  }, [session, book.id, book.seriesId, totalPages]);

  useEffect(() => {
    if (
      totalPages > 0 &&
      (book.readProgress?.page ?? 0) >= totalPages &&
      !book.readProgress?.completed
    ) {
      session.track(totalPages);
    }
  }, [book.readProgress?.completed, book.readProgress?.page, session, totalPages]);

  useEffect(() => {
    session.setAnonymous(isAnonymous);
  }, [session, isAnonymous]);

  useEffect(() => {
    const flush = () => session.flush();
    const flushWhenHidden = () => {
      if (document.visibilityState === "hidden") flush();
    };

    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", flushWhenHidden);

    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", flushWhenHidden);
      session.flush();
    };
  }, [session]);

  return session;
}

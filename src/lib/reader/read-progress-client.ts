import { ERROR_CODES, type ErrorCode } from "@/constants/errorCodes";
import { getErrorMessage } from "@/utils/errors";

/** Endpoint stable du lecteur : son chemin ne dépend pas des IDs d'action du build. */
export const READER_PROGRESS_ROUTE = "/api/reader/progress";

export type ReadProgressWriteResult =
  | { success: true; code: "OK"; message: string }
  | { success: false; code: ErrorCode; message: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseResult(body: unknown): ReadProgressWriteResult | null {
  if (!isRecord(body)) return null;
  if (typeof body.success !== "boolean" || typeof body.message !== "string") return null;
  if (typeof body.code !== "string" || body.code.length === 0) return null;
  if (body.success) {
    return body.code === "OK"
      ? { success: true, code: "OK", message: body.message }
      : null;
  }
  if (body.code === "OK") return null;
  return { success: false, code: body.code as ErrorCode, message: body.message };
}

/**
 * Écrit la progression du lecteur sur la route stable (ADR 0034). Un
 * redéploiement ne change pas ce chemin, contrairement à l'ID d'une Server
 * Action embarqué dans l'ancien build du client encore ouvert. `keepalive`
 * laisse le flush de `pagehide` / démontage aboutir pendant une navigation.
 */
export async function persistReadProgress(
  bookId: string,
  page: number,
  completed: boolean = false,
  seriesId?: string | null
): Promise<ReadProgressWriteResult> {
  const response = await fetch(READER_PROGRESS_ROUTE, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ bookId, page, completed, seriesId: seriesId ?? null }),
    credentials: "same-origin",
    cache: "no-store",
    keepalive: true,
  });

  const body: unknown = await response.json().catch(() => null);
  const result = parseResult(body);
  if (result) return result;

  // Le proxy répond 401 dans l'enveloppe `{ error: { code: "UNAUTHORIZED" } }`
  // avant que la route ne tourne : on le ramène au code du catalogue.
  if (response.status === 401) {
    return {
      success: false,
      code: ERROR_CODES.AUTH.UNAUTHENTICATED,
      message: getErrorMessage(ERROR_CODES.AUTH.UNAUTHENTICATED),
    };
  }

  throw new Error(
    `${getErrorMessage(ERROR_CODES.CLIENT.REQUEST_FAILED)} (HTTP ${response.status})`
  );
}

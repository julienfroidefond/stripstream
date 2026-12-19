import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { ERROR_CODES, type ErrorCode } from "@/constants/errorCodes";
import { getErrorMessage } from "@/utils/errors";
import { writeReadProgress } from "@/lib/reader/read-progress-write";

/**
 * Endpoint stable du lecteur (ADR 0034). Son chemin ne dépend pas des IDs de
 * Server Action du build : un onglet resté ouvert pendant un redéploiement
 * continue d'écrire sa progression sur la nouvelle version.
 */

const NO_STORE = { "Cache-Control": "no-store" };

interface ReadProgressPayload {
  bookId: string;
  page: number;
  completed: boolean;
  seriesId: string | null;
}

function failure(code: ErrorCode, message: string, status: number): NextResponse {
  return NextResponse.json({ success: false, code, message }, { status, headers: NO_STORE });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCrossSiteFetch(request: NextRequest): boolean {
  const site = request.headers.get("sec-fetch-site")?.toLowerCase();
  return site !== undefined && site !== "same-origin" && site !== "none";
}

function hasJsonContentType(request: NextRequest): boolean {
  const contentType = (request.headers.get("content-type") ?? "").split(";")[0]?.trim().toLowerCase();
  return contentType === "application/json";
}

function parsePayload(body: unknown): ReadProgressPayload | null {
  if (!isRecord(body)) return null;

  const { bookId, page, completed = false, seriesId = null } = body;
  if (typeof bookId !== "string" || bookId.trim().length === 0) return null;
  if (typeof page !== "number" || !Number.isSafeInteger(page) || page < 1) return null;
  if (typeof completed !== "boolean") return null;
  if (seriesId !== null && typeof seriesId !== "string") return null;

  return {
    bookId,
    page,
    completed,
    seriesId: seriesId === "" ? null : seriesId,
  };
}

function statusForFailure(code: ErrorCode): number {
  if (code === ERROR_CODES.AUTH.UNAUTHENTICATED) return 401;
  if (code === ERROR_CODES.AUTH.FORBIDDEN) return 403;
  return 500;
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  // Le cookie de session est SameSite=Lax et le corps doit être du JSON :
  // ces contrôles ferment la porte à un POST intersite simple.
  if (isCrossSiteFetch(request)) {
    return failure(
      ERROR_CODES.AUTH.FORBIDDEN,
      getErrorMessage(ERROR_CODES.AUTH.FORBIDDEN),
      403
    );
  }
  if (!hasJsonContentType(request)) {
    return failure(
      ERROR_CODES.CLIENT.REQUEST_FAILED,
      "Content-Type must be application/json",
      415
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return failure(ERROR_CODES.CLIENT.REQUEST_FAILED, "Invalid JSON body", 400);
  }

  const payload = parsePayload(body);
  if (!payload) {
    return failure(
      ERROR_CODES.CLIENT.REQUEST_FAILED,
      "Invalid read progress payload",
      400
    );
  }

  const result = await writeReadProgress(
    payload.bookId,
    payload.page,
    payload.completed,
    payload.seriesId,
    "route"
  );

  return NextResponse.json(result, {
    status: result.success ? 200 : statusForFailure(result.code),
    headers: NO_STORE,
  });
}

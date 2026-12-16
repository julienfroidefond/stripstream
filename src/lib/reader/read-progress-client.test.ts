import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ERROR_CODES } from "@/constants/errorCodes";
import { persistReadProgress, READER_PROGRESS_ROUTE } from "./read-progress-client";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("persistReadProgress", () => {
  it("posts the update to the stable reader progress endpoint", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValue(
      jsonResponse({ success: true, code: "OK", message: "ok" })
    );

    const result = await persistReadProgress("book-1", 4, true, "series-1");

    expect(result).toEqual({ success: true, code: "OK", message: "ok" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(READER_PROGRESS_ROUTE);
    expect(init).toMatchObject({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      cache: "no-store",
      keepalive: true,
    });
    expect(JSON.parse(init?.body as string)).toEqual({
      bookId: "book-1",
      page: 4,
      completed: true,
      seriesId: "series-1",
    });
  });

  it("defaults completed and sends a null seriesId when absent", async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValue(
      jsonResponse({ success: true, code: "OK", message: "ok" })
    );

    await persistReadProgress("book-1", 2);

    const init = fetchMock.mock.calls[0][1];
    expect(JSON.parse(init?.body as string)).toEqual({
      bookId: "book-1",
      page: 2,
      completed: false,
      seriesId: null,
    });
  });

  it("returns a failure result from the route", async () => {
    const payload = {
      success: false,
      code: ERROR_CODES.BOOK.PROGRESS_UPDATE_ERROR,
      message: "failed",
    };
    vi.mocked(fetch).mockResolvedValue(jsonResponse(payload, 500));

    await expect(persistReadProgress("book-1", 2)).resolves.toEqual(payload);
  });

  it.each([
    ["a non-JSON response", new Response("nope", { status: 502 })],
    ["a malformed success payload", jsonResponse({ success: true, message: "ok" })],
    [
      "a malformed failure payload",
      jsonResponse({ success: false, code: "", message: "failed" }, 400),
    ],
    [
      "a failure flagged OK",
      jsonResponse({ success: false, code: "OK", message: "failed" }, 400),
    ],
  ])("throws for %s", async (_label, response) => {
    vi.mocked(fetch).mockResolvedValue(response);

    await expect(persistReadProgress("book-1", 2)).rejects.toThrow(
      "Request failed (HTTP"
    );
  });

  it("maps a proxy 401 envelope to AUTH_UNAUTHENTICATED", async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse(
        {
          error: {
            code: "UNAUTHORIZED",
            message: "Unauthorized access",
            name: "Unauthorized",
          },
        },
        401
      )
    );

    await expect(persistReadProgress("book-1", 2)).resolves.toMatchObject({
      success: false,
      code: ERROR_CODES.AUTH.UNAUTHENTICATED,
    });
  });

  it("propagates network errors", async () => {
    vi.mocked(fetch).mockRejectedValue(new TypeError("Failed to fetch"));

    await expect(persistReadProgress("book-1", 2)).rejects.toThrow("Failed to fetch");
  });
});

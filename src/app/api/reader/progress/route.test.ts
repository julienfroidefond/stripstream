import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

import { ERROR_CODES } from "@/constants/errorCodes";

const { writeReadProgress } = vi.hoisted(() => ({
  writeReadProgress: vi.fn(),
}));

vi.mock("@/lib/reader/read-progress-write", () => ({ writeReadProgress }));

import { POST } from "./route";

const URL = "http://localhost/api/reader/progress";
const VALID = {
  bookId: "book-1",
  page: 3,
  completed: false,
  seriesId: "series-1",
};

function post(
  body: unknown,
  options: { headers?: Record<string, string>; rawBody?: string } = {}
): NextRequest {
  return new NextRequest(URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "sec-fetch-site": "same-origin",
      ...options.headers,
    },
    body: options.rawBody ?? JSON.stringify(body),
  });
}

beforeEach(() => {
  writeReadProgress.mockReset();
  writeReadProgress.mockResolvedValue({
    success: true,
    code: "OK",
    message: "Progression mise à jour",
  });
});

describe("POST /api/reader/progress", () => {
  it("forwards a valid update to the shared mutation and prevents caching", async () => {
    const response = await POST(post(VALID));

    expect(writeReadProgress).toHaveBeenCalledTimes(1);
    expect(writeReadProgress).toHaveBeenCalledWith("book-1", 3, false, "series-1", "route");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual({
      success: true,
      code: "OK",
      message: "Progression mise à jour",
    });
  });

  it("defaults completed to false and seriesId to null", async () => {
    const response = await POST(post({ bookId: "book-1", page: 2 }));

    expect(writeReadProgress).toHaveBeenCalledWith("book-1", 2, false, null, "route");
    expect(response.status).toBe(200);
  });

  it("normalizes an empty seriesId to null", async () => {
    await POST(post({ ...VALID, seriesId: "" }));

    expect(writeReadProgress).toHaveBeenCalledWith("book-1", 3, false, null, "route");
  });

  it("accepts a non-browser client without a Sec-Fetch-Site header", async () => {
    const request = new NextRequest(URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(VALID),
    });

    const response = await POST(request);

    expect(response.status).toBe(200);
    expect(writeReadProgress).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["cross-site", 403, ERROR_CODES.AUTH.FORBIDDEN],
    ["same-site", 403, ERROR_CODES.AUTH.FORBIDDEN],
  ])("rejects a %s fetch before reading the body", async (site, status, code) => {
    const response = await POST(post(VALID, { headers: { "sec-fetch-site": site } }));

    expect(response.status).toBe(status);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      code,
    });
    expect(writeReadProgress).not.toHaveBeenCalled();
  });

  it("requires a JSON content type", async () => {
    const response = await POST(
      post(VALID, { headers: { "content-type": "text/plain" } })
    );

    expect(response.status).toBe(415);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      code: ERROR_CODES.CLIENT.REQUEST_FAILED,
    });
    expect(writeReadProgress).not.toHaveBeenCalled();
  });

  it("accepts the JSON content type with a charset parameter", async () => {
    const response = await POST(
      post(VALID, { headers: { "content-type": "application/json; charset=utf-8" } })
    );

    expect(response.status).toBe(200);
    expect(writeReadProgress).toHaveBeenCalledTimes(1);
  });

  it("rejects malformed JSON with a 400", async () => {
    const response = await POST(post(null, { rawBody: "{" }));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      code: ERROR_CODES.CLIENT.REQUEST_FAILED,
    });
    expect(writeReadProgress).not.toHaveBeenCalled();
  });

  it.each([
    ["a non-object body", []],
    ["a null body", null],
    ["a missing bookId", { page: 2 }],
    ["a blank bookId", { bookId: "   ", page: 2 }],
    ["a non-string bookId", { bookId: 42, page: 2 }],
    ["a zero page", { bookId: "book-1", page: 0 }],
    ["a negative page", { bookId: "book-1", page: -1 }],
    ["a fractional page", { bookId: "book-1", page: 1.5 }],
    ["a string page", { bookId: "book-1", page: "2" }],
    ["a non-boolean completed", { bookId: "book-1", page: 2, completed: "yes" }],
    ["a non-string seriesId", { bookId: "book-1", page: 2, seriesId: 12 }],
  ])("rejects %s without calling the mutation", async (_label, body) => {
    const response = await POST(post(body));

    expect(response.status).toBe(400);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      code: ERROR_CODES.CLIENT.REQUEST_FAILED,
    });
    expect(writeReadProgress).not.toHaveBeenCalled();
  });

  it.each([
    [ERROR_CODES.AUTH.UNAUTHENTICATED, 401],
    [ERROR_CODES.AUTH.FORBIDDEN, 403],
    [ERROR_CODES.BOOK.PROGRESS_UPDATE_ERROR, 500],
    [ERROR_CODES.PROVIDER.NOT_CONFIGURED, 500],
  ])("maps a failed action result %s to HTTP %i", async (code, status) => {
    const result = { success: false, code, message: "failed" };
    writeReadProgress.mockResolvedValue(result);

    const response = await POST(post(VALID));

    expect(response.status).toBe(status);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual(result);
  });
});

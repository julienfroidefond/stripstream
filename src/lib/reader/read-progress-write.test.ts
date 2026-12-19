import { beforeEach, describe, expect, it, vi } from "vitest";

import { ERROR_CODES } from "@/constants/errorCodes";
import type { IMediaProvider } from "@/lib/providers/provider.interface";
import { AppError } from "@/utils/errors";

const mocks = vi.hoisted(() => ({
  getProvider: vi.fn(),
  requireUserId: vi.fn(),
  getPreferences: vi.fn(),
  invalidateReadProgress: vi.fn(),
}));

vi.mock("@/lib/providers/provider.factory", () => ({
  getProvider: mocks.getProvider,
}));

vi.mock("@/lib/auth/session", () => ({
  requireUserId: mocks.requireUserId,
  requireAdmin: vi.fn(),
}));

vi.mock("@/lib/services/preferences.service", () => ({
  PreferencesService: { getPreferences: mocks.getPreferences },
}));

vi.mock("@/lib/cache/invalidation", () => ({
  invalidateReadProgress: mocks.invalidateReadProgress,
}));

vi.mock("@/lib/logger", () => ({
  default: { warn: vi.fn(), error: vi.fn() },
}));

import { writeReadProgress } from "./read-progress-write";

const provider = {
  saveReadProgress: vi.fn(),
} as unknown as IMediaProvider;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getProvider.mockResolvedValue(provider);
  mocks.requireUserId.mockResolvedValue(7);
  mocks.getPreferences.mockResolvedValue({ anonymousMode: false });
  vi.mocked(provider.saveReadProgress).mockResolvedValue(undefined);
});

describe("writeReadProgress", () => {
  it("saves the progress through the active provider and invalidates its series", async () => {
    const result = await writeReadProgress("book-1", 4, true, "series-1");

    expect(result).toMatchObject({
      success: true,
      code: "OK",
      message: "Progression mise à jour",
    });
    expect(provider.saveReadProgress).toHaveBeenCalledWith("book-1", 4, true);
    expect(mocks.invalidateReadProgress).toHaveBeenCalledTimes(1);
    expect(mocks.invalidateReadProgress).toHaveBeenCalledWith("series-1", "action");
  });

  it("forwards the Route Handler context to the invalidation recipe", async () => {
    await writeReadProgress("book-1", 4, true, "series-1", "route");

    expect(mocks.invalidateReadProgress).toHaveBeenCalledWith("series-1", "route");
  });

  it("uses the caller's preferences through the runner", async () => {
    await writeReadProgress("book-1", 2);

    expect(mocks.requireUserId).toHaveBeenCalledTimes(1);
    expect(mocks.getPreferences).toHaveBeenCalledWith(7);
    expect(provider.saveReadProgress).toHaveBeenCalledWith("book-1", 2, false);
    expect(mocks.invalidateReadProgress).toHaveBeenCalledWith(undefined, "action");
  });

  it("skips the write in anonymous mode", async () => {
    mocks.getPreferences.mockResolvedValue({ anonymousMode: true });

    const result = await writeReadProgress("book-1", 4, false, "series-1");

    expect(result).toMatchObject({ success: true, code: "OK" });
    expect(provider.saveReadProgress).not.toHaveBeenCalled();
    expect(mocks.invalidateReadProgress).not.toHaveBeenCalled();
  });

  it("returns the progress error code without invalidating when the provider fails", async () => {
    vi.mocked(provider.saveReadProgress).mockRejectedValue(new Error("boom"));

    const result = await writeReadProgress("book-1", 4, false, "series-1");

    expect(result).toMatchObject({
      success: false,
      code: ERROR_CODES.BOOK.PROGRESS_UPDATE_ERROR,
    });
    expect(mocks.invalidateReadProgress).not.toHaveBeenCalled();
  });

  it("reports an unauthenticated caller without resolving the provider", async () => {
    mocks.requireUserId.mockRejectedValue(new AppError(ERROR_CODES.AUTH.UNAUTHENTICATED));

    const result = await writeReadProgress("book-1", 4);

    expect(result).toMatchObject({
      success: false,
      code: ERROR_CODES.AUTH.UNAUTHENTICATED,
    });
    expect(mocks.getProvider).not.toHaveBeenCalled();
  });
});

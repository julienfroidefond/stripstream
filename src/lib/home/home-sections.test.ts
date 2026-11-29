import { describe, expect, it } from "vitest";

import { HOME_FEED_IDS } from "./feed-page";
import {
  DEFAULT_HOME_SECTIONS,
  defaultHomeSections,
  normalizeHomeSections,
} from "./home-sections";

describe("home sections", () => {
  it("declares every home feed exactly once in the default order", () => {
    const ids = DEFAULT_HOME_SECTIONS.map((section) => section.id);

    expect(ids).toHaveLength(HOME_FEED_IDS.length);
    expect([...ids].sort()).toEqual([...HOME_FEED_IDS].sort());
  });

  it("returns an independent copy of the default order", () => {
    const sections = defaultHomeSections();
    sections[0].visible = false;

    expect(defaultHomeSections()[0].visible).toBe(true);
  });

  it.each([undefined, null, "", "not-an-array", {}, []])(
    "falls back to the full default list for %p",
    (value) => {
      expect(normalizeHomeSections(value)).toEqual(defaultHomeSections());
    }
  );

  it("keeps the user order and visibility", () => {
    expect(
      normalizeHomeSections([
        { id: "recently-read", visible: true },
        { id: "favorites", visible: false },
        { id: "new-in-series", visible: true },
      ])
    ).toEqual([
      { id: "recently-read", visible: true },
      { id: "favorites", visible: false },
      { id: "new-in-series", visible: true },
      { id: "ongoing", visible: true },
      { id: "recommendations", visible: true },
      { id: "reading-lists", visible: true },
      { id: "latest-series", visible: true },
    ]);
  });

  it("drops unknown ids and duplicates", () => {
    const normalized = normalizeHomeSections([
      { id: "ongoing", visible: false },
      { id: "ongoing", visible: true },
      { id: "unknown", visible: true },
      null,
      "favorites",
    ]);

    expect(normalized.filter((section) => section.id === "ongoing")).toEqual([
      { id: "ongoing", visible: false },
    ]);
    expect(normalized.some((section) => section.id === ("unknown" as never))).toBe(false);
    expect(normalized).toHaveLength(HOME_FEED_IDS.length);
  });

  it("treats anything but an explicit false as visible", () => {
    const normalized = normalizeHomeSections([
      { id: "ongoing" },
      { id: "favorites", visible: "yes" },
      { id: "new-in-series", visible: false },
    ]);

    expect(normalized.find((section) => section.id === "ongoing")?.visible).toBe(true);
    expect(normalized.find((section) => section.id === "favorites")?.visible).toBe(true);
    expect(normalized.find((section) => section.id === "new-in-series")?.visible).toBe(false);
  });
});

import { describe, expect, it } from "vitest";

import { bookSpotlightHeading } from "./spotlight-title";

describe("bookSpotlightHeading", () => {
  it("préfère la série et met le tome en suffixe", () => {
    expect(
      bookSpotlightHeading(
        { title: "Dragon_Ball_SD_T11_Tome_11", seriesName: "Dragon Ball SD" },
        "Tome 11"
      )
    ).toEqual({
      title: "Dragon Ball SD",
      volumeSuffix: "Tome 11",
      showVolumeInMeta: false,
    });
  });

  it("garde le nom du tome et le tome en métadonnées sans série", () => {
    expect(
      bookSpotlightHeading(
        { title: "Dragon_Ball_SD_T11_Tome_11", seriesName: null },
        "Tome 11"
      )
    ).toEqual({
      title: "Dragon_Ball_SD_T11_Tome_11",
      volumeSuffix: null,
      showVolumeInMeta: true,
    });
  });

  it("affiche la série seule quand le tome n'a pas de numéro", () => {
    expect(
      bookSpotlightHeading(
        { title: "Dragon_Ball_SD_T11_Tome_11", seriesName: "Dragon Ball SD" },
        null
      )
    ).toEqual({
      title: "Dragon Ball SD",
      volumeSuffix: null,
      showVolumeInMeta: false,
    });
  });

  it("retombe sur le libellé du tome quand rien d'autre n'est disponible", () => {
    expect(
      bookSpotlightHeading({ title: "   ", seriesName: "  " }, "Tome 11")
    ).toEqual({
      title: "Tome 11",
      volumeSuffix: null,
      showVolumeInMeta: false,
    });
  });
});

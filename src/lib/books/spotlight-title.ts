import type { NormalizedBook } from "@/lib/providers/types";

export interface BookSpotlightHeading {
  /** Titre principal de la diapositive. */
  title: string;
  /** Libellé du tome, affiché en suffixe du titre quand la série porte le titre. */
  volumeSuffix: string | null;
  /** Le tome doit-il rester dans la ligne de métadonnées ? */
  showVolumeInMeta: boolean;
}

/**
 * Titre d'une diapositive de livre, aligné sur « Reprendre la lecture » : la
 * série porte le titre et le tome s'affiche en suffixe. Le nom du tome (souvent
 * le nom de fichier fourni par le provider) ne sert que de repli ; le tome
 * reste dans les métadonnées quand il n'est pas déjà en suffixe.
 */
export function bookSpotlightHeading(
  book: Pick<NormalizedBook, "title" | "seriesName">,
  volumeLabel: string | null
): BookSpotlightHeading {
  const bookTitle = book.title?.trim() || null;
  const seriesTitle = book.seriesName?.trim() || null;
  const title = seriesTitle ?? bookTitle ?? volumeLabel ?? "";
  const volumeSuffix = seriesTitle && volumeLabel ? volumeLabel : null;

  return {
    title,
    volumeSuffix,
    showVolumeInMeta: !volumeSuffix && Boolean(bookTitle && volumeLabel),
  };
}

import { HOME_FEED_IDS, type HomeFeed } from "./feed-page";

/**
 * Un carrousel de l'accueil et sa visibilité.
 *
 * L'ordre du tableau est l'ordre d'affichage : l'accueil rend les entrées
 * visibles dans cet ordre, et le hero « Reprendre la lecture » reste toujours
 * en tête (il n'est pas un carrousel).
 */
export interface HomeSectionPreference {
  id: HomeFeed;
  visible: boolean;
}

/**
 * Ordre par défaut : celui que l'accueil rendait avant que l'utilisateur
 * puisse régler ses carrousels. Il diffère volontairement de l'ordre de
 * déclaration du registre (`HOME_FEED_IDS`), qui ne pilote que le chargement.
 */
export const DEFAULT_HOME_SECTIONS: readonly HomeSectionPreference[] = [
  { id: "new-in-series", visible: true },
  { id: "ongoing", visible: true },
  { id: "favorites", visible: true },
  { id: "recommendations", visible: true },
  { id: "reading-lists", visible: true },
  { id: "latest-series", visible: true },
  { id: "recently-read", visible: true },
];

/** Clé de traduction du titre de chaque carrousel (accueil et réglages). */
export const HOME_SECTION_LABEL_KEYS: Record<HomeFeed, string> = {
  "new-in-series": "home.sections.new_in_series",
  ongoing: "home.sections.continue_series",
  favorites: "home.sections.favorites",
  recommendations: "home.sections.recommendations",
  "reading-lists": "home.sections.reading_lists",
  "latest-series": "home.sections.latest_series",
  "recently-read": "home.sections.recently_added",
};

/** Copie indépendante de l'ordre par défaut (l'objet de préférences est partagé). */
export function defaultHomeSections(): HomeSectionPreference[] {
  return DEFAULT_HOME_SECTIONS.map((section) => ({ ...section }));
}

function isHomeFeedId(value: unknown): value is HomeFeed {
  return (
    typeof value === "string" &&
    (HOME_FEED_IDS as readonly string[]).includes(value)
  );
}

/**
 * Normalise la valeur JSON stockée (ou absente) en liste complète et ordonnée.
 *
 * - les identifiants inconnus sont ignorés (un flux retiré ne casse pas le rendu) ;
 * - les doublons sont fusionnés ;
 * - un carrousel absent de la valeur stockée est ajouté à sa position par
 *   défaut (un flux nouveau apparaît visible, sans migration de données) ;
 * - une valeur non-tableau ou vide retombe sur l'ordre par défaut complet.
 */
export function normalizeHomeSections(value: unknown): HomeSectionPreference[] {
  const normalized: HomeSectionPreference[] = [];
  const seen = new Set<HomeFeed>();

  if (Array.isArray(value)) {
    for (const entry of value) {
      if (!entry || typeof entry !== "object") continue;

      const { id, visible } = entry as { id?: unknown; visible?: unknown };
      if (!isHomeFeedId(id) || seen.has(id)) continue;

      seen.add(id);
      normalized.push({ id, visible: visible !== false });
    }
  }

  for (const section of DEFAULT_HOME_SECTIONS) {
    if (!seen.has(section.id)) normalized.push({ ...section });
  }

  return normalized;
}

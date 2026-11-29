import { Suspense } from "react";
import {
  HomeCarouselSkeleton,
  HomeHeroSkeleton,
  HomeReadingListSkeleton,
  HomeRecommendationSkeleton,
} from "@/components/home/HomeContent";
import { ContinueReadingHero } from "@/components/home/ContinueReadingHero";
import { HomeClientWrapper } from "@/components/home/HomeClientWrapper";
import { HomeWelcome } from "@/components/home/HomeWelcome";
import { MediaRow } from "@/components/home/MediaRow";
import { ReadingListRow } from "@/components/home/ReadingListRow";
import { DeferredRecommendations } from "@/components/home/DeferredRecommendations";
import { SurfaceBoundary } from "@/components/ui/SurfaceBoundary";
import { ErrorMessage } from "@/components/ui/ErrorMessage";
import { ERROR_CODES } from "@/constants/errorCodes";
import type { HomeFeed, HomeFeedItem, HomeFeedState } from "@/lib/home/feed-page";
import { loadHomeFeeds, type HomeFeedStates } from "@/lib/home/home-feeds";
import {
  defaultHomeSections,
  HOME_SECTION_LABEL_KEYS,
} from "@/lib/home/home-sections";
import { loadSurface } from "@/lib/surfaces/load-surface";
import {
  Bookmark,
  BookOpen,
  Heart,
  History,
  LibraryBig,
  Sparkles,
  Wand2,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export default function HomePage() {
  return (
    <HomeClientWrapper>
      <Suspense fallback={<HomePageSkeleton />}>
        <HomeStreamingContent />
      </Suspense>
    </HomeClientWrapper>
  );
}

/**
 * Rendu de l'accueil. La politique (masquage anonyme, repli vide, règle
 * « tout a échoué ») vit dans `loadHomeFeeds` : la page ne fait que rendre
 * les états déjà réglés.
 */
async function HomeStreamingContent() {
  const surface = await loadSurface({
    name: "home",
    fallbackCode: ERROR_CODES.HOME.FETCH_ERROR,
    missingProvider: "unavailable",
    load: async ({ provider, isAnonymous, userId, preferences }) =>
      loadHomeFeeds(
        provider,
        { isAnonymous, userId },
        { carousels: preferences.homeSections }
      ),
  });

  return (
    <SurfaceBoundary
      surface={surface}
      unavailable={() => <HomeWelcome />}
      ready={({ feeds, outage }, { preferences }) => {
        // Le hero reste en tête ; seuls les carrousels se règlent et s'ordonnent.
        const visibleCarousels = preferences.homeSections.filter(
          (section) => section.visible
        );

        return (
          <div className="space-y-10 pb-2">
            <Suspense fallback={null}>
              <HomeOutage outage={outage} />
            </Suspense>
            <Suspense fallback={<HomeHeroSkeleton />}>
              <ContinueReadingSection state={feeds["continue-reading"]} />
            </Suspense>

            {visibleCarousels.map(({ id }) => (
              <Suspense key={id} fallback={<CarouselSkeleton carousel={id} />}>
                <CarouselSection carousel={id} feeds={feeds} />
              </Suspense>
            ))}
          </div>
        );
      }}
    />
  );
}

/** Icône d'en-tête de chaque carrousel (squelette et rangée). */
const CAROUSEL_ICONS: Record<HomeFeed, LucideIcon> = {
  "new-in-series": BookOpen,
  ongoing: LibraryBig,
  favorites: Heart,
  recommendations: Wand2,
  "reading-lists": Bookmark,
  "latest-series": Sparkles,
  "recently-read": History,
};

/** Rend la rangée correspondant au carrousel configuré. */
function CarouselSection({
  carousel,
  feeds,
}: {
  carousel: HomeFeed;
  feeds: HomeFeedStates;
}) {
  switch (carousel) {
    case "new-in-series":
      return (
        <MediaSection
          feed="new-in-series"
          state={feeds["new-in-series"]}
          titleKey={HOME_SECTION_LABEL_KEYS["new-in-series"]}
          iconName="BookOpen"
        />
      );
    case "ongoing":
      return (
        <MediaSection
          feed="ongoing"
          state={feeds.ongoing}
          titleKey={HOME_SECTION_LABEL_KEYS.ongoing}
          iconName="LibraryBig"
        />
      );
    case "favorites":
      return (
        <MediaSection
          feed="favorites"
          state={feeds.favorites}
          titleKey={HOME_SECTION_LABEL_KEYS.favorites}
          iconName="Heart"
        />
      );
    case "recommendations":
      return <RecommendationsSection state={feeds.recommendations} />;
    case "reading-lists":
      return <ReadingListsSection state={feeds["reading-lists"]} />;
    case "latest-series":
      return (
        <MediaSection
          feed="latest-series"
          state={feeds["latest-series"]}
          titleKey={HOME_SECTION_LABEL_KEYS["latest-series"]}
          iconName="Sparkles"
        />
      );
    case "recently-read":
      return (
        <MediaSection
          feed="recently-read"
          state={feeds["recently-read"]}
          titleKey={HOME_SECTION_LABEL_KEYS["recently-read"]}
          iconName="History"
        />
      );
  }
}

/** Squelette adapté à la rangée, pour ne déplacer aucun pixel à l'arrivée. */
function CarouselSkeleton({ carousel }: { carousel: HomeFeed }) {
  if (carousel === "reading-lists") {
    return <HomeReadingListSkeleton icon={Bookmark} />;
  }
  if (carousel === "recommendations") {
    return <HomeRecommendationSkeleton />;
  }

  return <HomeCarouselSkeleton icon={CAROUSEL_ICONS[carousel]} />;
}

async function ContinueReadingSection({
  state,
}: {
  state: HomeFeedStates["continue-reading"];
}) {
  const { page } = await state;
  if (page.items.length === 0) return null;

  return (
    <ContinueReadingHero
      initialItems={page.items}
      initialHasMore={page.hasMore}
    />
  );
}

type MediaFeed =
  | "ongoing"
  | "new-in-series"
  | "favorites"
  | "latest-series"
  | "recently-read";

async function MediaSection({
  feed,
  state,
  titleKey,
  iconName,
}: {
  feed: MediaFeed;
  state: Promise<HomeFeedState<HomeFeedItem<MediaFeed>>>;
  titleKey: string;
  iconName: string;
}) {
  const { page } = await state;
  if (page.items.length === 0) return null;

  return (
    <MediaRow
      titleKey={titleKey}
      items={page.items}
      initialHasMore={page.hasMore}
      iconName={iconName}
      feed={feed}
    />
  );
}

async function RecommendationsSection({
  state,
}: {
  state: HomeFeedStates["recommendations"];
}) {
  const { status } = await state;
  return status === "deferred" ? <DeferredRecommendations /> : null;
}

async function ReadingListsSection({
  state,
}: {
  state: HomeFeedStates["reading-lists"];
}) {
  const { page } = await state;
  if (page.items.length === 0) return null;

  return <ReadingListRow lists={page.items} initialHasMore={page.hasMore} />;
}

async function HomeOutage({ outage }: { outage: Promise<boolean> }) {
  if (!(await outage)) return null;

  return (
    <main className="container mx-auto px-4 pt-8">
      <ErrorMessage errorCode={ERROR_CODES.HOME.FETCH_ERROR} />
    </main>
  );
}

function HomePageSkeleton() {
  return (
    <div className="space-y-10 pb-2">
      <HomeHeroSkeleton />
      {defaultHomeSections().map(({ id }) => (
        <CarouselSkeleton key={id} carousel={id} />
      ))}
    </div>
  );
}

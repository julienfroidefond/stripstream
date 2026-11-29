"use client";

import { useCallback } from "react";
import {
  Bookmark,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Heart,
  History,
  LayoutList,
  LibraryBig,
  Sparkles,
  Wand2,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { usePreferences } from "@/contexts/PreferencesContext";
import { useTranslate } from "@/hooks/useTranslate";
import type { HomeFeed } from "@/lib/home/feed-page";
import {
  HOME_SECTION_LABEL_KEYS,
  type HomeSectionPreference,
} from "@/lib/home/home-sections";
import { cn } from "@/lib/utils";

const SECTION_ICONS: Record<HomeFeed, LucideIcon> = {
  "new-in-series": BookOpen,
  ongoing: LibraryBig,
  favorites: Heart,
  recommendations: Wand2,
  "reading-lists": Bookmark,
  "latest-series": Sparkles,
  "recently-read": History,
};

/**
 * Ordre et visibilité des carrousels de l'accueil.
 *
 * Chaque changement écrit la liste complète (ordre + visible) : le serveur
 * revalide `/` et le prochain rendu de l'accueil respecte le réglage sans
 * requête client supplémentaire.
 */
export function HomeSectionsSettings() {
  const { t } = useTranslate();
  const { preferences, updatePreferences } = usePreferences();

  const save = useCallback(
    (sections: HomeSectionPreference[], feedback: "all" | "errors") => {
      void updatePreferences({ homeSections: sections }, { feedback });
    },
    [updatePreferences]
  );

  const toggle = (id: HomeFeed, visible: boolean) => {
    save(
      preferences.homeSections.map((section) =>
        section.id === id ? { ...section, visible } : section
      ),
      "all"
    );
  };

  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= preferences.homeSections.length) return;

    const next = [...preferences.homeSections];
    [next[index], next[target]] = [next[target], next[index]];
    save(next, "errors");
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <LayoutList className="h-5 w-5 text-primary" />
          <CardTitle>{t("settings.homeSections.title")}</CardTitle>
        </div>
        <CardDescription>{t("settings.homeSections.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="space-y-2">
          {preferences.homeSections.map((section, index) => {
            const Icon = SECTION_ICONS[section.id];
            const title = t(HOME_SECTION_LABEL_KEYS[section.id]);
            const switchId = `home-section-${section.id}`;

            return (
              <li
                key={section.id}
                className="flex items-center gap-3 rounded-lg border border-border/60 bg-muted/30 px-3 py-2"
              >
                <Icon
                  aria-hidden
                  className={cn(
                    "h-4 w-4 shrink-0",
                    section.visible ? "text-primary" : "text-muted-foreground"
                  )}
                />
                <Label
                  htmlFor={switchId}
                  className={cn(
                    "min-w-0 flex-1 cursor-pointer truncate",
                    !section.visible && "text-muted-foreground"
                  )}
                >
                  {title}
                </Label>

                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    disabled={index === 0}
                    aria-label={t("settings.homeSections.moveUp", { title })}
                    onClick={() => move(index, -1)}
                  >
                    <ChevronUp className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    disabled={index === preferences.homeSections.length - 1}
                    aria-label={t("settings.homeSections.moveDown", { title })}
                    onClick={() => move(index, 1)}
                  >
                    <ChevronDown className="h-4 w-4" />
                  </Button>
                </div>

                <Switch
                  id={switchId}
                  checked={section.visible}
                  onCheckedChange={(checked) => toggle(section.id, checked)}
                  aria-label={t("settings.homeSections.toggle", { title })}
                />
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}

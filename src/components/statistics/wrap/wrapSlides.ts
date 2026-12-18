import SeasonalWrapArtistsSlide from "@/components/statistics/wrap/SeasonalWrapArtistsSlide.vue";
import SeasonalWrapHeadlineSlide from "@/components/statistics/wrap/SeasonalWrapHeadlineSlide.vue";
import SeasonalWrapListenSlide from "@/components/statistics/wrap/SeasonalWrapListenSlide.vue";
import SeasonalWrapOutroSlide from "@/components/statistics/wrap/SeasonalWrapOutroSlide.vue";
import SeasonalWrapTasteSlide from "@/components/statistics/wrap/SeasonalWrapTasteSlide.vue";
import SeasonalWrapTracksSlide from "@/components/statistics/wrap/SeasonalWrapTracksSlide.vue";
import type { StatisticsSeasonalWrap } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import type { Component } from "vue";

export interface WrapSlide {
  id: string;
  // shown above the slide and announced when it comes into view
  title: string;
  // takes the wrap and the title as props
  component: Component;
}

/**
 * The slides of the seasonal wrap dialog in their order, for a wrap named by its months.
 * The top artists slide is left out without top artists, the taste slide without genres and release years.
 */
export function wrapSlides(
  wrap: StatisticsSeasonalWrap,
  months: string,
): WrapSlide[] {
  const slides: WrapSlide[] = [
    {
      id: "headline",
      title: $t("statistics_wrap_title", { months }),
      component: SeasonalWrapHeadlineSlide,
    },
    {
      id: "top-artists",
      title: $t("statistics_top_artists"),
      component: SeasonalWrapArtistsSlide,
    },
    {
      id: "top-tracks",
      title: $t("statistics_top_tracks"),
      component: SeasonalWrapTracksSlide,
    },
    {
      id: "listening",
      title: $t("statistics_when_you_listen"),
      component: SeasonalWrapListenSlide,
    },
    {
      id: "taste",
      title: $t("statistics_wrap_taste"),
      component: SeasonalWrapTasteSlide,
    },
    {
      id: "outro",
      title: $t("statistics_wrap_in_short", { months }),
      component: SeasonalWrapOutroSlide,
    },
  ];
  const empty: string[] = [];
  if (!wrap.top_artists.length) empty.push("top-artists");
  if (!wrap.genres.length && !wrap.decades.length) empty.push("taste");
  return slides.filter((slide) => !empty.includes(slide.id));
}

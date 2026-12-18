import SeasonalWrapArtistsSlide from "@/components/statistics/wrap/SeasonalWrapArtistsSlide.vue";
import SeasonalWrapHeadlineSlide from "@/components/statistics/wrap/SeasonalWrapHeadlineSlide.vue";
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
 * The top artists slide is left out when the wrap has none.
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
  ];
  return wrap.top_artists.length
    ? slides
    : slides.filter((slide) => slide.id !== "top-artists");
}

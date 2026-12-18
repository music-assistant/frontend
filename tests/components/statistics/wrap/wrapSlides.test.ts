import SeasonalWrapArtistsSlide from "@/components/statistics/wrap/SeasonalWrapArtistsSlide.vue";
import SeasonalWrapHeadlineSlide from "@/components/statistics/wrap/SeasonalWrapHeadlineSlide.vue";
import SeasonalWrapTracksSlide from "@/components/statistics/wrap/SeasonalWrapTracksSlide.vue";
import { wrapSlides } from "@/components/statistics/wrap/wrapSlides";
import { describe, expect, it } from "vitest";
import { seasonalWrap } from "../../../fixtures/seasonalWrap";

describe("wrapSlides", () => {
  it("puts the headline first, then the top artists and the top tracks", () => {
    expect(
      wrapSlides(seasonalWrap(), "Dec to Feb").map(({ title, component }) => ({
        title,
        component,
      })),
    ).toEqual([
      { title: "Your Dec to Feb wrap", component: SeasonalWrapHeadlineSlide },
      { title: "Top artists", component: SeasonalWrapArtistsSlide },
      { title: "Top tracks", component: SeasonalWrapTracksSlide },
    ]);
  });
});

import SeasonalWrapArtistsSlide from "@/components/statistics/wrap/SeasonalWrapArtistsSlide.vue";
import SeasonalWrapHeadlineSlide from "@/components/statistics/wrap/SeasonalWrapHeadlineSlide.vue";
import SeasonalWrapListenSlide from "@/components/statistics/wrap/SeasonalWrapListenSlide.vue";
import SeasonalWrapOutroSlide from "@/components/statistics/wrap/SeasonalWrapOutroSlide.vue";
import SeasonalWrapTasteSlide from "@/components/statistics/wrap/SeasonalWrapTasteSlide.vue";
import SeasonalWrapTracksSlide from "@/components/statistics/wrap/SeasonalWrapTracksSlide.vue";
import { wrapSlides } from "@/components/statistics/wrap/wrapSlides";
import { describe, expect, it } from "vitest";
import { seasonalWrap } from "../../../fixtures/seasonalWrap";

describe("wrapSlides", () => {
  it("puts the headline first, then the top artists, the top tracks, when you listen, your taste and the season in short", () => {
    expect(
      wrapSlides(seasonalWrap(), "Dec to Feb").map(({ title, component }) => ({
        title,
        component,
      })),
    ).toEqual([
      { title: "Your Dec to Feb wrap", component: SeasonalWrapHeadlineSlide },
      { title: "Top artists", component: SeasonalWrapArtistsSlide },
      { title: "Top tracks", component: SeasonalWrapTracksSlide },
      { title: "When you listen", component: SeasonalWrapListenSlide },
      { title: "Your taste", component: SeasonalWrapTasteSlide },
      { title: "Dec to Feb in short", component: SeasonalWrapOutroSlide },
    ]);
  });

  it("leaves your taste out without genres and release years", () => {
    expect(
      wrapSlides(seasonalWrap({ genres: [], decades: [] }), "Dec to Feb").map(
        ({ id }) => id,
      ),
    ).not.toContain("taste");
  });
});

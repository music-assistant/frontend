import StatisticsAudiobooksSection from "@/components/statistics/StatisticsAudiobooksSection.vue";
import type {
  StatisticsData,
  StatisticsSection,
} from "@/composables/useStatistics";
import {
  ArtistType,
  MediaType,
  type StatisticsPeriod,
  type StatisticsTimeSeriesPoint,
} from "@/plugins/api/interfaces";
import { i18n } from "@/plugins/i18n";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { itemMapping } from "../../fixtures/itemMapping";

const { getLibraryArtistTypes } = vi.hoisted(() => ({
  getLibraryArtistTypes: vi.fn(),
}));

vi.mock("@/plugins/api", () => ({ default: { getLibraryArtistTypes } }));
vi.mock("@/composables/useMediaPlayState", () => ({
  useMediaPlayState: () => ({ connected: true, playActionInProgress: false }),
}));
vi.mock("@/helpers/media_item_actions", () => ({
  handleMediaItemClick: vi.fn(),
}));

enableAutoUnmount(afterEach);

const originalLocale = i18n.global.locale.value;

beforeEach(() => {
  i18n.global.locale.value = "en_GB";
  getLibraryArtistTypes.mockReset();
  getLibraryArtistTypes.mockResolvedValue([
    ArtistType.AUTHOR,
    ArtistType.NARRATOR,
  ]);
});

afterEach(() => {
  i18n.global.locale.value = originalLocale;
});

const listenedPoints: StatisticsTimeSeriesPoint[] = [
  { timestamp: "2026-10-14", value: 5400 },
];

async function mountSection(
  data: Partial<StatisticsData>,
  period: StatisticsPeriod = "week",
  failed: StatisticsSection[] = [],
) {
  const wrapper = mount(StatisticsAudiobooksSection, {
    props: {
      period,
      failed: new Set(failed),
      data: {
        audiobookPodcastListeningOverTime: [],
        finishedAudiobooks: [],
        audiobookListeningTime: [],
        podcastListeningTime: [],
        authorListeningTime: [],
        narratorListeningTime: [],
        ...data,
      } as StatisticsData,
    },
    global: {
      stubs: {
        EditorialMediaCard: {
          props: ["item"],
          template: "<span data-testid='cover'>{{ item.name }}</span>",
        },
        // charts draw with Unovis, which needs a real layout engine; the stub
        // shows the values as the chart's accessible summary does
        StatisticsPlaysChart: {
          props: ["data", "formatValue"],
          template: `<p data-testid="chart">{{
            data.map((datum) => datum.label + ": " + formatValue(datum.plays)).join(", ")
          }}</p>`,
        },
      },
    },
  });
  await flushPromises();
  return wrapper;
}

const finishedBooks = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    item: itemMapping({
      item_id: `${index}`,
      name: `Book ${index}`,
      media_type: MediaType.AUDIOBOOK,
    }),
    play_count: 1,
  }));

const cardTitles = (wrapper: Awaited<ReturnType<typeof mountSection>>) =>
  wrapper.findAll("header h2").map((title) => title.text());

describe("StatisticsAudiobooksSection", () => {
  it.each([
    {
      period: "week",
      points: [
        { timestamp: "2026-10-13", value: 120 },
        { timestamp: "2026-10-14", value: 5400 },
      ],
      summary: "Tuesday 13 October: 2 min, Wednesday 14 October: 1 h 30 min",
    },
    {
      period: "all_time",
      points: [{ timestamp: "2026-10", value: 7200 }],
      summary: "October 2026: 2 h",
    },
  ] as const)(
    "charts the listening time of each $period bucket with its unit",
    async ({ period, points, summary }) => {
      const wrapper = await mountSection(
        { audiobookPodcastListeningOverTime: [...points] },
        period,
      );

      expect(wrapper.get('[data-testid="chart"]').text()).toBe(summary);
    },
  );

  it("stays hidden below a minute of listening", async () => {
    const wrapper = await mountSection({
      audiobookPodcastListeningOverTime: [
        { timestamp: "2026-10-13", value: 20 },
      ],
    });

    expect(wrapper.html()).toBe("<!--v-if-->");
  });

  it.each([
    { finished: 25, count: "25" },
    // as many as the server lists
    { finished: 500, count: "500+" },
  ])(
    "counts $finished finished books as $count but shows only the first covers",
    async ({ finished, count }) => {
      // finished in another app, so there is no listening time
      const wrapper = await mountSection({
        audiobookPodcastListeningOverTime: [
          { timestamp: "2026-10-14", value: 0 },
        ],
        finishedAudiobooks: finishedBooks(finished),
      });

      expect(wrapper.get("h2").text()).toBe("Audiobooks");
      expect(cardTitles(wrapper)).toEqual(["Finished audiobooks"]);
      expect(wrapper.get('[data-testid="finished-count"]').text()).toBe(count);
      const covers = wrapper.findAll('[data-testid="cover"]');
      expect(covers).toHaveLength(20);
      expect(covers[0].text()).toBe("Book 0");
    },
  );

  it("keeps its place while another period loads", async () => {
    const wrapper = await mountSection({
      audiobookPodcastListeningOverTime: listenedPoints,
      audiobookListeningTime: [{ name: "Dune", minutes: 90 }],
    });

    await wrapper.setProps({ loading: true });

    expect(cardTitles(wrapper)).toEqual(["Listening time", "Top audiobooks"]);
    expect(wrapper.text()).not.toContain("Dune");
  });

  it.each([
    {
      listener: "audiobook",
      data: {
        audiobookListeningTime: [{ name: "Dune", minutes: 90 }],
        authorListeningTime: [{ name: "Frank Herbert", minutes: 90 }],
      },
      failed: [],
      heading: "Audiobooks",
      titles: ["Listening time", "Top audiobooks", "Top authors"],
    },
    {
      listener: "podcast",
      data: { podcastListeningTime: [{ name: "The Daily", minutes: 90 }] },
      failed: [],
      heading: "Podcasts",
      titles: ["Listening time", "Top podcasts"],
    },
    {
      listener: "audiobook and podcast",
      data: {
        audiobookListeningTime: [{ name: "Dune", minutes: 60 }],
        podcastListeningTime: [{ name: "The Daily", minutes: 30 }],
      },
      failed: [],
      heading: "Audiobooks and podcasts",
      titles: ["Listening time", "Top audiobooks", "Top podcasts"],
    },
    {
      listener: "podcast, with audiobooks failing to load,",
      data: { podcastListeningTime: [{ name: "The Daily", minutes: 90 }] },
      failed: ["audiobookListeningTime"] as StatisticsSection[],
      heading: "Audiobooks and podcasts",
      titles: ["Listening time", "Top audiobooks", "Top podcasts"],
    },
  ])(
    "shows a $listener listener only the cards with something to show, and names them",
    async ({ data, failed, heading, titles }) => {
      const wrapper = await mountSection(
        { audiobookPodcastListeningOverTime: listenedPoints, ...data },
        "week",
        failed,
      );

      expect(wrapper.get("h2").text()).toBe(heading);
      expect(cardTitles(wrapper)).toEqual(titles);
    },
  );

  it("offers no tab for people without listening time", async () => {
    const wrapper = await mountSection({
      audiobookPodcastListeningOverTime: listenedPoints,
      narratorListeningTime: [{ name: "Scott Brick", minutes: 90 }],
    });

    expect(cardTitles(wrapper)).toEqual(["Listening time", "Top narrators"]);
    expect(wrapper.text()).toContain("Scott Brick");
    expect(wrapper.find('[role="tab"]').exists()).toBe(false);
  });

  it.each([
    {
      types: [ArtistType.SINGER, ArtistType.AUTHOR, ArtistType.NARRATOR],
      title: ["Top authors"],
      tabs: ["Authors", "Narrators"],
    },
    { types: [ArtistType.AUTHOR], title: ["Top authors"], tabs: [] },
    { types: [ArtistType.NARRATOR], title: ["Top narrators"], tabs: [] },
    { types: [ArtistType.SINGER], title: [], tabs: [] },
  ])(
    "shows only the people the library knows ($types)",
    async ({ types, title, tabs }) => {
      getLibraryArtistTypes.mockResolvedValue(types);
      const wrapper = await mountSection({
        audiobookPodcastListeningOverTime: listenedPoints,
        authorListeningTime: [{ name: "Frank Herbert", minutes: 90 }],
        narratorListeningTime: [{ name: "Scott Brick", minutes: 90 }],
      });

      expect(cardTitles(wrapper)).toEqual(["Listening time", ...title]);
      expect(wrapper.findAll('[role="tab"]').map((tab) => tab.text())).toEqual(
        tabs,
      );
    },
  );
});

import type { StatisticsData } from "@/composables/useStatistics";
import type {
  StatisticsSeasonalWrap,
  StatisticsUsers,
} from "@/plugins/api/interfaces";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { ref, shallowRef } from "vue";
import { seasonalWrap, untimedSummary } from "../fixtures/seasonalWrap";

const { api, statistics, toast } = vi.hoisted(() => ({
  api: { state: { value: "initialized" }, getSeasonalWrap: vi.fn() },
  toast: { error: vi.fn(), success: vi.fn() },
  statistics: {} as {
    data: { value: StatisticsData };
    failed: { value: ReadonlySet<string> };
    loading: { value: boolean };
  },
}));

vi.mock("@/plugins/api", () => ({
  default: api,
  ConnectionState: { INITIALIZED: "initialized" },
}));
vi.mock("@/plugins/auth", () => ({
  authManager: { hasScope: () => true },
}));
vi.mock("@/composables/useStatistics", () => ({
  useStatistics: () => statistics,
  useStatisticsUsers: () => ({ users: shallowRef([]), loaded: ref(true) }),
}));
vi.mock("vue-sonner", () => ({ toast }));
vi.mock("@/composables/useEscapeBack", () => ({ useEscapeBack: vi.fn() }));
vi.mock("vue-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-router")>()),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useRoute: () => ({ query: {} }),
}));

enableAutoUnmount(afterEach);

// the first import transforms the view's whole module graph, which can take
// longer than a test may; later imports after resetModules reuse it
beforeAll(() => import("@/views/StatisticsView.vue"), 60_000);

beforeEach(() => {
  statistics.data = shallowRef({
    playsOverTime: [],
    topTracks: [],
    topAlbums: [],
    topArtists: [],
    listeningActivity: [],
    listeningTime: [],
    genreDistribution: [],
    decadeDistribution: [],
    audiobookPodcastListeningOverTime: [],
    finishedAudiobooks: [],
    audiobookListeningTime: [],
    podcastListeningTime: [],
    authorListeningTime: [],
    narratorListeningTime: [],
    radioListeningTime: [],
  });
  statistics.failed = shallowRef(new Set());
  statistics.loading = ref(false);
  api.getSeasonalWrap.mockReset();
  toast.error.mockReset();
});

// the wrap is module state, so every test starts a fresh one;
// loadWrap stands in for the dialog, which starts loading it once connected
async function mountView(users: StatisticsUsers = {}, loadWrap = true) {
  vi.resetModules();
  if (loadWrap) {
    const { useSeasonalWrap } = await import("@/composables/useSeasonalWrap");
    void useSeasonalWrap().load();
  }
  const { default: StatisticsView } =
    await import("@/views/StatisticsView.vue");
  return mount(StatisticsView, {
    props: { period: "month", users },
    global: {
      // the cards are tested on their own; only their place matters here
      stubs: {
        StatisticsHeroCard: {
          props: ["loading"],
          template: '<div data-testid="hero" :data-loading="loading" />',
        },
        StatisticsTopArtistCard: true,
        StatisticsListeningWindowCard: true,
        StatisticsGenreCard: true,
        StatisticsDecadeCard: true,
        StatisticsArtistTimeCard: true,
        StatisticsAudiobooksSection: true,
        ListeningHeatmapCard: true,
        StatisticsMostPlayed: true,
        StatisticsTopItemsTable: true,
        StatisticsUserSelect: true,
        StatisticsPeriodSelect: true,
      },
    },
  });
}

type ViewWrapper = Awaited<ReturnType<typeof mountView>>;
const findBanner = (wrapper: ViewWrapper) =>
  wrapper.find('[data-testid="seasonal-wrap-banner"]');
const findPlaceholder = (wrapper: ViewWrapper) =>
  wrapper.find('[data-testid="seasonal-wrap-placeholder"]');
// what sits between the header and the hero card, if anything
const betweenHeaderAndHero = (wrapper: ViewWrapper) => {
  const hero = wrapper.get('[data-testid="hero"]').element;
  const previous = hero.previousElementSibling;
  if (previous?.tagName === "HEADER") return null;
  expect(previous?.previousElementSibling?.tagName).toBe("HEADER");
  return previous;
};

async function mountWhileLoading() {
  const request = Promise.withResolvers<StatisticsSeasonalWrap | null>();
  api.getSeasonalWrap.mockReturnValue(request.promise);
  const wrapper = await mountView();
  await flushPromises();
  return { wrapper, answer: request.resolve };
}

describe("StatisticsView with a seasonal wrap", () => {
  it.each<{ users: StatisticsUsers }>([
    { users: {} },
    { users: { all_users: true } },
    { users: { users: ["alice", "bob"] } },
  ])(
    "shows the banner above the hero card for the users $users",
    async ({ users }) => {
      api.getSeasonalWrap.mockResolvedValue(seasonalWrap());
      const wrapper = await mountView(users);
      await flushPromises();

      const banner = findBanner(wrapper);
      expect(banner.text()).toContain("Your Dec to Feb wrap is ready");
      expect(banner.text()).toContain("About 94 hours, 1,612 plays");
      expect(banner.element.nextElementSibling).toBe(
        wrapper.get('[data-testid="hero"]').element,
      );
    },
  );

  it("names only the plays in the banner when no listening time is known", async () => {
    api.getSeasonalWrap.mockResolvedValue(
      seasonalWrap({ summary: untimedSummary() }),
    );
    const wrapper = await mountView();
    await flushPromises();

    expect(findBanner(wrapper).get("p").text()).toBe("1,612 plays");
  });

  it("shows no banner when the user has no wrap", async () => {
    api.getSeasonalWrap.mockResolvedValue(null);
    const wrapper = await mountView();
    await flushPromises();

    expect(findBanner(wrapper).exists()).toBe(false);
  });

  it("never requests the wrap itself", async () => {
    await mountView({}, false);
    await flushPromises();

    expect(api.getSeasonalWrap).not.toHaveBeenCalled();
  });

  it("holds the banner's place while the wrap loads, without holding back the cards", async () => {
    const { wrapper } = await mountWhileLoading();

    expect(betweenHeaderAndHero(wrapper)).toBe(
      findPlaceholder(wrapper).element,
    );
    expect(wrapper.get('[data-testid="hero"]').attributes("data-loading")).toBe(
      "false",
    );
  });

  it("drops the placeholder when the user has no wrap", async () => {
    const { wrapper, answer } = await mountWhileLoading();

    answer(null);
    await flushPromises();

    expect(findPlaceholder(wrapper).exists()).toBe(false);
    expect(betweenHeaderAndHero(wrapper)).toBeNull();
  });

  it("puts the banner in the placeholder's place", async () => {
    const { wrapper, answer } = await mountWhileLoading();

    answer(seasonalWrap());
    await flushPromises();

    expect(findPlaceholder(wrapper).exists()).toBe(false);
    expect(betweenHeaderAndHero(wrapper)).toBe(findBanner(wrapper).element);
  });

  it("shows no banner and no error when the request fails", async () => {
    api.getSeasonalWrap.mockRejectedValue(new Error("connection lost"));
    const wrapper = await mountView();
    await flushPromises();

    expect(findBanner(wrapper).exists()).toBe(false);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("opens the wrap from the banner", async () => {
    api.getSeasonalWrap.mockResolvedValue(seasonalWrap());
    const wrapper = await mountView();
    await flushPromises();

    await findBanner(wrapper).get("button").trigger("click");

    const { useSeasonalWrap } = await import("@/composables/useSeasonalWrap");
    expect(useSeasonalWrap().open.value).toBe(true);
  });
});

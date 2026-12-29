import HomeWidgetRows from "@/components/HomeWidgetRows.vue";
import type { RecommendationFolder } from "@/plugins/api/interfaces";
import { RecommendationFolderType } from "@/plugins/api/interfaces";
import {
  enableAutoUnmount,
  flushPromises,
  shallowMount,
} from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";

const api = vi.hoisted(() => ({
  providers: {},
  getRecommendations: vi.fn(),
  getRecentlyPlayedItems: vi.fn(),
  getPlaysOverTime: vi.fn(),
  getRecommendationItems: vi.fn(),
  getLibraryGenres: vi.fn(),
  getGenreMediaCounts: vi.fn(),
  getProviderManifest: vi.fn(),
  getProviderName: vi.fn(),
  subscribe: vi.fn(() => () => {}),
}));

vi.mock("@/plugins/api", () => ({ default: api }));
vi.mock("@/plugins/store", () => ({
  store: {
    currentUser: { user_id: "user", preferences: {} },
    enabledPlugins: new Set(),
  },
}));
vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));
vi.mock("@/plugins/breakpoint", () => ({ getBreakpointValue: () => false }));
vi.mock("@/composables/useOrderedPlayers", () => ({
  useOrderedPlayers: () => ref([]),
  useShowActivePlayersFirst: () => ref(true),
  useShowSelectedPlayerFirst: () => ref(true),
}));
vi.mock("@/helpers/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/helpers/navigation")>()),
  returnedByHistory: () => false,
}));
vi.mock("vue-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-router")>()),
  useRouter: () => ({}),
}));

const FOLDER = {
  item_id: "recently_added",
  provider: "library",
  uri: "library://folder/recently_added",
  name: "Recently added",
  enabled_by_default: true,
  type: RecommendationFolderType.DEFAULT,
  supports_provider_filter: false,
  supports_hide_played: false,
} as RecommendationFolder;

const pending = () => new Promise<never>(() => {});

const mountRows = () =>
  shallowMount(HomeWidgetRows, {
    global: {
      mocks: { $t: (key: string) => key },
      stubs: { StatisticsTeaserRow: { template: '<div class="stats" />' } },
    },
  });

enableAutoUnmount(afterEach);
afterEach(() => vi.restoreAllMocks());

describe("Discover first load", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getRecommendations.mockResolvedValue([FOLDER]);
    api.getRecentlyPlayedItems.mockResolvedValue([]);
    api.getPlaysOverTime.mockResolvedValue([]);
    api.getRecommendationItems.mockResolvedValue([]);
    api.getLibraryGenres.mockResolvedValue([]);
  });

  it.each([
    ["recently played pending", "getRecentlyPlayedItems", pending],
    [
      "recently played failed",
      "getRecentlyPlayedItems",
      () => Promise.reject(new Error("x")),
    ],
    ["plays check pending", "getPlaysOverTime", pending],
    [
      "plays check failed",
      "getPlaysOverTime",
      () => Promise.reject(new Error("x")),
    ],
  ] as const)(
    "requests shelf items once the catalog is in, with %s",
    async (_name, method, reply) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      api[method].mockImplementation(reply);

      mountRows();
      await flushPromises();

      expect(api.getRecommendationItems).toHaveBeenCalledWith(
        FOLDER.provider,
        FOLDER.item_id,
        undefined,
        false,
      );
    },
  );

  it("reveals the page while the statistics row waits for plays", async () => {
    let answerPlays: (points: unknown[]) => void = () => {};
    api.getPlaysOverTime.mockReturnValue(
      new Promise((resolve) => (answerPlays = resolve)),
    );

    const wrapper = mountRows();
    await flushPromises();
    expect(wrapper.find(".ed-loading").exists()).toBe(false);
    expect(wrapper.get(".stats").attributes("pending")).toBe("true");

    answerPlays([{ count: 1 }]);
    await flushPromises();
    expect(wrapper.get(".stats").attributes("pending")).toBe("false");
  });
});

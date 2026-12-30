import StatisticsTopItemsTable from "@/components/statistics/StatisticsTopItemsTable.vue";
import {
  MediaType,
  type StatisticsTopItemResult,
} from "@/plugins/api/interfaces";
import { i18n } from "@/plugins/i18n";
import { store } from "@/plugins/store";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ref, shallowRef } from "vue";
import { itemMapping } from "../../fixtures/itemMapping";
import { user } from "../../fixtures/user";

const { setUserPreference, useStatisticsTopItems, handleMenuBtnClick } =
  vi.hoisted(() => ({
    setUserPreference: vi.fn(),
    useStatisticsTopItems: vi.fn(),
    handleMenuBtnClick: vi.fn(),
  }));

vi.mock("@/composables/useStatistics", () => ({ useStatisticsTopItems }));
vi.mock("@/composables/userPreferences", () => ({ setUserPreference }));
vi.mock("@/helpers/media_item_actions", () => ({
  handleMediaItemClick: vi.fn(),
  handleMenuBtnClick,
}));

const TAB_PREFERENCE_KEY = "statistics.topItemsTab";
const originalUser = store.currentUser;
const originalLocale = i18n.global.locale.value;

function signInWith(preferences: Record<string, unknown>) {
  store.currentUser = user({ user_id: "user-1", preferences });
}

function mountTable() {
  return mount(StatisticsTopItemsTable, {
    props: { active: true, period: "week", tracks: [] },
  });
}

// the tab the table asks the top items for
function shownTab() {
  return useStatisticsTopItems.mock.calls[0][0].mediaType;
}

enableAutoUnmount(afterEach);

beforeEach(() => {
  i18n.global.locale.value = "en_GB";
  useStatisticsTopItems.mockReset();
  useStatisticsTopItems.mockReturnValue({
    items: shallowRef([]),
    loading: ref(false),
    error: ref(false),
  });
  setUserPreference.mockReset();
  setUserPreference.mockResolvedValue(true);
  handleMenuBtnClick.mockReset();
  signInWith({});
});

afterEach(() => {
  i18n.global.locale.value = originalLocale;
  store.currentUser = originalUser;
});

describe("StatisticsTopItemsTable", () => {
  it("opens on the tracks without a saved tab", () => {
    const wrapper = mountTable();

    expect(shownTab().value).toBe(MediaType.TRACK);
    expect(wrapper.text()).toContain("Top tracks");
  });

  it("opens with the tab the user saved", () => {
    signInWith({ [TAB_PREFERENCE_KEY]: MediaType.ALBUM });
    const wrapper = mountTable();

    expect(shownTab().value).toBe(MediaType.ALBUM);
    expect(wrapper.text()).toContain("Top albums");
  });

  it.each(["radio", 7])("falls back to the tracks for a saved %s", (saved) => {
    signInWith({ [TAB_PREFERENCE_KEY]: saved });
    mountTable();

    expect(shownTab().value).toBe(MediaType.TRACK);
  });

  it("saves a newly chosen tab, and nothing on mount alone", async () => {
    mountTable();
    await flushPromises();
    expect(setUserPreference).not.toHaveBeenCalled();

    shownTab().value = MediaType.PLAYLIST;
    await flushPromises();

    expect(setUserPreference).toHaveBeenCalledExactlyOnceWith(
      TAB_PREFERENCE_KEY,
      MediaType.PLAYLIST,
    );
  });

  it.each([
    { inOwnStatistics: false as const, expectedOptions: undefined },
    {
      inOwnStatistics: true as const,
      expectedOptions: { inOwnStatistics: true },
    },
  ])(
    "right-clicking a row opens the context menu with inOwnStatistics=$inOwnStatistics",
    async ({ inOwnStatistics, expectedOptions }) => {
      const entry: StatisticsTopItemResult = {
        item: itemMapping({
          media_type: MediaType.TRACK,
          item_id: "track-1",
          name: "My Track",
        }),
        play_count: 5,
      };
      // tracks are shown on the default tracks tab, so pass them as the tracks prop
      const wrapper = mount(StatisticsTopItemsTable, {
        props: {
          active: true,
          period: "week",
          tracks: [entry],
          inOwnStatistics,
        },
      });
      await flushPromises();

      const row = wrapper.find("tbody tr");
      await row.trigger("contextmenu");

      expect(handleMenuBtnClick).toHaveBeenCalledOnce();
      expect(handleMenuBtnClick).toHaveBeenCalledWith(
        entry.item,
        expect.any(Number),
        expect.any(Number),
        undefined,
        true,
        undefined,
        undefined,
        undefined,
        expectedOptions,
      );
    },
  );
});

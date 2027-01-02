import { MediaType, type HiddenTrack } from "@/plugins/api/interfaces";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { eventbus } from "@/plugins/eventbus";
import StatisticsHiddenTracksView from "@/views/StatisticsHiddenTracksView.vue";
import { itemMapping } from "../fixtures/itemMapping";

const { listHiddenTracks, showTrack, toastSuccess, toastError } = vi.hoisted(
  () => ({
    listHiddenTracks: vi.fn(),
    showTrack: vi.fn(),
    toastSuccess: vi.fn(),
    toastError: vi.fn(),
  }),
);

vi.mock("@/plugins/api", () => ({
  default: { listHiddenTracks, showTrack },
}));
vi.mock("@/plugins/eventbus", async () => ({
  eventbus: (await import("mitt")).default(),
}));
vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));
vi.mock("vue-sonner", () => ({
  toast: { success: toastSuccess, error: toastError },
}));
vi.mock("@/composables/useEscapeBack", () => ({ useEscapeBack: vi.fn() }));
vi.mock("@/composables/useCanonicalLocale", () => ({
  useCanonicalLocale: () => "en",
}));
vi.mock("@/helpers/navigation", () => ({ goBack: vi.fn() }));
vi.mock("@/helpers/statistics_format", () => ({
  formatDate: (_timestamp: number) => "1 Jan 2026",
}));
vi.mock("@/plugins/store", () => ({
  store: { mobileLayout: false },
}));
vi.mock("@/components/MediaItemThumb.vue", () => ({
  default: { name: "MediaItemThumb", template: "<span />" },
}));
vi.mock("vue-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-router")>()),
  useRouter: () => ({
    push: vi.fn(),
    options: { history: { state: { back: null } } },
  }),
}));

enableAutoUnmount(afterEach);

function hiddenTrack(overrides: Partial<HiddenTrack> = {}): HiddenTrack {
  return {
    item: itemMapping({ media_type: MediaType.TRACK, name: "Test Track" }),
    hidden_at: Date.UTC(2026, 0, 1, 12) / 1000,
    ...overrides,
  };
}

beforeEach(() => {
  listHiddenTracks.mockReset();
  showTrack.mockReset();
  toastSuccess.mockReset();
  toastError.mockReset();
});

describe("StatisticsHiddenTracksView", () => {
  it("shows loading skeletons while the list is being fetched", async () => {
    listHiddenTracks.mockReturnValue(new Promise(() => {}));
    const wrapper = mount(StatisticsHiddenTracksView);
    await nextTick();

    expect(wrapper.find("[aria-busy='true']").exists()).toBe(true);
  });

  it("renders each hidden track after loading", async () => {
    listHiddenTracks.mockResolvedValue([
      hiddenTrack({ item: itemMapping({ name: "Song A" }) }),
      hiddenTrack({ item: itemMapping({ name: "Song B" }) }),
    ]);
    const wrapper = mount(StatisticsHiddenTracksView);
    await flushPromises();

    expect(wrapper.text()).toContain("Song A");
    expect(wrapper.text()).toContain("Song B");
  });

  it("shows the hidden-at date for each track", async () => {
    listHiddenTracks.mockResolvedValue([hiddenTrack()]);
    const wrapper = mount(StatisticsHiddenTracksView);
    await flushPromises();

    expect(wrapper.text()).toContain("1 Jan 2026");
  });

  it("shows the empty state when no tracks are hidden", async () => {
    listHiddenTracks.mockResolvedValue([]);
    const wrapper = mount(StatisticsHiddenTracksView);
    await flushPromises();

    expect(wrapper.text()).toContain("statistics_hidden_tracks_empty");
  });

  it("shows an error state when the API call fails", async () => {
    listHiddenTracks.mockRejectedValue(new Error("network error"));
    const wrapper = mount(StatisticsHiddenTracksView);
    await flushPromises();

    expect(wrapper.find('[role="alert"]').exists()).toBe(true);
    expect(wrapper.text()).toContain("statistics_section_failed");
  });

  it("calls showTrack and reloads the list when unhide is clicked", async () => {
    const track = hiddenTrack();
    listHiddenTracks.mockResolvedValue([track]);
    showTrack.mockResolvedValue(undefined);
    const wrapper = mount(StatisticsHiddenTracksView);
    await flushPromises();

    await wrapper
      .find('button[title="statistics_show_track"]')
      .trigger("click");
    await flushPromises();

    expect(showTrack).toHaveBeenCalledWith(
      track.item.item_id,
      track.item.provider,
      { suppressGlobalError: true },
    );
    // second call reloads the list
    expect(listHiddenTracks).toHaveBeenCalledTimes(2);
    expect(toastSuccess).toHaveBeenCalledWith(
      "statistics_hidden_track_removed",
    );
  });

  it("reloads the list when a track is restored from the undo of its hide", async () => {
    listHiddenTracks.mockResolvedValueOnce([hiddenTrack()]);
    listHiddenTracks.mockResolvedValue([]);
    const wrapper = mount(StatisticsHiddenTracksView);
    await flushPromises();
    expect(wrapper.text()).toContain("Test Track");

    eventbus.emit("statisticsHiddenTracksChanged");
    await flushPromises();
    expect(wrapper.text()).not.toContain("Test Track");

    wrapper.unmount();
    eventbus.emit("statisticsHiddenTracksChanged");
    expect(listHiddenTracks).toHaveBeenCalledTimes(2);
  });

  it("shows an error toast when unhide fails", async () => {
    const track = hiddenTrack();
    listHiddenTracks.mockResolvedValue([track]);
    showTrack.mockRejectedValue(new Error("server error"));
    const wrapper = mount(StatisticsHiddenTracksView);
    await flushPromises();

    await wrapper
      .find('button[title="statistics_show_track"]')
      .trigger("click");
    await flushPromises();

    expect(toastError).toHaveBeenCalledWith(
      "statistics_hidden_track_undo_failed",
    );
  });
});

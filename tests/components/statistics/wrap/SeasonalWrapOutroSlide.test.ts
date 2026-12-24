import SeasonalWrapOutroSlide from "@/components/statistics/wrap/SeasonalWrapOutroSlide.vue";
import { useSeasonalWrap } from "@/composables/useSeasonalWrap";
import { handlePlayBtnClick } from "@/helpers/media_item_actions";
import { ApiCommandError } from "@/plugins/api/errors";
import type { StatisticsSeasonalWrap } from "@/plugins/api/interfaces";
import { i18n } from "@/plugins/i18n";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryHistory, createRouter } from "vue-router";
import { playlist } from "../../../fixtures/playlist";
import { seasonalWrap, untimedSummary } from "../../../fixtures/seasonalWrap";

const { api, hasScope, toast } = vi.hoisted(() => ({
  api: {
    state: { value: "initialized" },
    createPlaylist: vi.fn(),
    addPlaylistTracks: vi.fn(),
  },
  hasScope: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@/plugins/api", () => ({
  default: api,
  ConnectionState: { INITIALIZED: "initialized" },
}));
vi.mock("@/plugins/auth", () => ({ authManager: { hasScope } }));
vi.mock("@/helpers/media_item_actions", () => ({
  handlePlayBtnClick: vi.fn(),
}));
vi.mock("vue-sonner", () => ({ toast }));

enableAutoUnmount(afterEach);

const originalLocale = i18n.global.locale.value;
const { wrap: heldWrap, open } = useSeasonalWrap();
const savedPlaylist = playlist({ item_id: "42", provider: "library" });

beforeEach(() => {
  i18n.global.locale.value = "en_GB";
  hasScope.mockReturnValue(true);
  api.createPlaylist.mockResolvedValue(savedPlaylist);
  api.addPlaylistTracks.mockResolvedValue({});
});

afterEach(() => {
  i18n.global.locale.value = originalLocale;
  heldWrap.value = null;
  vi.clearAllMocks();
});

async function mountSlide(wrap = seasonalWrap(), path = "/") {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", component: { template: "<div />" } },
      {
        path: "/statistics",
        name: "statistics",
        component: { template: "<div />" },
      },
      {
        path: "/playlists/:provider/:itemId",
        name: "playlist",
        component: { template: "<div />" },
      },
    ],
  });
  await router.push(path);
  const push = vi.spyOn(router, "push");
  heldWrap.value = wrap;
  open.value = true;
  const wrapper = mount(SeasonalWrapOutroSlide, {
    global: { plugins: [i18n, router] },
    props: { wrap, title: "Dec to Feb in short" },
  });
  const button = (label: string) =>
    wrapper.findAll("button").find((b) => b.text() === label);
  return { wrapper, push, button };
}

const stats = (wrapper: Awaited<ReturnType<typeof mountSlide>>["wrapper"]) =>
  wrapper
    .findAll("dl > div")
    .map((stat) => [stat.get("dt").text(), stat.get("dd").text()]);

// the fixture's tracks with the second one no longer available
const withUnavailableTrack = (): StatisticsSeasonalWrap => {
  const wrap = seasonalWrap();
  wrap.top_tracks[1].item.available = false;
  return wrap;
};

describe("SeasonalWrapOutroSlide", () => {
  it("sums up the season", async () => {
    const { wrapper } = await mountSlide();

    expect(wrapper.get("h2").text()).toBe("That was Dec to Feb");
    expect(wrapper.text().replace(/\s/g, " ")).toContain(
      "1 Dec 2026 – 28 Feb 2027",
    );
    expect(stats(wrapper)).toEqual([
      ["Listening", "About 94 hours"],
      ["Plays", "1,612"],
      ["Top artist", "Jazzy Bazz"],
      ["Top track", "Hello"],
    ]);
  });

  it("leaves the top artist out without top artists", async () => {
    const { wrapper } = await mountSlide(seasonalWrap({ top_artists: [] }));

    expect(stats(wrapper).map(([label]) => label)).toEqual([
      "Listening",
      "Plays",
      "Top track",
    ]);
  });

  it("leaves the listening time out when it is unknown", async () => {
    const { wrapper } = await mountSlide(
      seasonalWrap({ summary: untimedSummary() }),
    );

    expect(stats(wrapper).map(([label]) => label)).toEqual([
      "Plays",
      "Top artist",
      "Top track",
    ]);
  });

  it("names the mix after the most played tracks when all are available", async () => {
    const { wrapper } = await mountSlide();

    expect(wrapper.text()).toContain("Your 4 most played tracks");
  });

  it("plays the top tracks that are available as the mix", async () => {
    const wrap = withUnavailableTrack();
    const { wrapper, button } = await mountSlide(wrap);

    expect(wrapper.text()).toContain("Your Dec to Feb mix");
    expect(wrapper.text()).toContain("3 tracks");
    expect(wrapper.text()).not.toContain("most played");
    await button("Play my mix")!.trigger("click");

    expect(handlePlayBtnClick).toHaveBeenCalledWith(
      [
        wrap.top_tracks[0].item,
        wrap.top_tracks[2].item,
        wrap.top_tracks[3].item,
      ],
      expect.any(Number),
      expect.any(Number),
    );
  });

  it("disables both mix buttons when no top track is available", async () => {
    const wrap = seasonalWrap();
    for (const entry of wrap.top_tracks) entry.item.available = false;
    const { button } = await mountSlide(wrap);

    expect(button("Play my mix")!.attributes("disabled")).toBeDefined();
    expect(button("Save as playlist")!.attributes("disabled")).toBeDefined();
  });

  it("saves the mix as a playlist named after its months and year and offers to open it", async () => {
    const wrap = withUnavailableTrack();
    const { button, push } = await mountSlide(wrap);

    await button("Save as playlist")!.trigger("click");
    await flushPromises();

    expect(api.createPlaylist).toHaveBeenCalledWith(
      "Dec to Feb 2027 mix",
      "builtin",
      ["track"],
    );
    expect(api.addPlaylistTracks).toHaveBeenCalledWith("42", [
      wrap.top_tracks[0].item.uri,
      wrap.top_tracks[2].item.uri,
      wrap.top_tracks[3].item.uri,
    ]);
    expect(toast.success).toHaveBeenCalledExactlyOnceWith("Playlist created");
    expect(button("Save as playlist")).toBeUndefined();

    await button("Open playlist")!.trigger("click");

    expect(open.value).toBe(false);
    expect(push).toHaveBeenCalledWith({
      name: "playlist",
      params: { itemId: "42", provider: "library" },
    });
  });

  it("disables saving while the playlist is being saved", async () => {
    let resolve: (value: typeof savedPlaylist) => void = () => {};
    api.createPlaylist.mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    const { button } = await mountSlide();

    await button("Save as playlist")!.trigger("click");
    expect(button("Save as playlist")!.attributes("disabled")).toBeDefined();
    await button("Save as playlist")!.trigger("click");

    resolve(savedPlaylist);
    await flushPromises();
    expect(api.createPlaylist).toHaveBeenCalledOnce();
  });

  it("still offers the saved playlist when the wrap is reopened, until another wrap comes", async () => {
    const first = await mountSlide();
    await first.button("Save as playlist")!.trigger("click");
    await flushPromises();
    first.wrapper.unmount();

    const reopened = await mountSlide();
    expect(reopened.button("Open playlist")).toBeDefined();
    expect(reopened.button("Save as playlist")).toBeUndefined();
    reopened.wrapper.unmount();

    const spring = seasonalWrap();
    spring.summary.period = "2027-03-01";
    const next = await mountSlide(spring);
    expect(next.button("Save as playlist")).toBeDefined();
  });

  it("shows one toast when saving fails", async () => {
    api.createPlaylist.mockRejectedValue(new Error("Connection lost"));
    const { button } = await mountSlide();

    await button("Save as playlist")!.trigger("click");
    await flushPromises();

    expect(toast.error).toHaveBeenCalledExactlyOnceWith(
      "Your mix could not be saved as a playlist.",
    );
    expect(toast.success).not.toHaveBeenCalled();
    expect(button("Save as playlist")!.attributes("disabled")).toBeUndefined();
  });

  it("leaves a refused save to the toast of the api", async () => {
    api.createPlaylist.mockRejectedValue(
      new ApiCommandError("Not allowed", 403, "Not allowed"),
    );
    const { button } = await mountSlide();

    await button("Save as playlist")!.trigger("click");
    await flushPromises();

    expect(toast.error).not.toHaveBeenCalled();
  });

  it("hides saving from a user who may not change the library", async () => {
    hasScope.mockReturnValue(false);
    const { button } = await mountSlide();

    expect(button("Save as playlist")).toBeUndefined();
    expect(button("Play my mix")).toBeDefined();
  });

  it("closes the wrap and opens the Statistics page", async () => {
    const { button, push } = await mountSlide();

    await button("All statistics")!.trigger("click");

    expect(open.value).toBe(false);
    expect(push).toHaveBeenCalledWith({ name: "statistics" });
  });

  it("only closes the wrap on the Statistics page, keeping its period", async () => {
    const { button, push } = await mountSlide(seasonalWrap(), "/statistics");

    await button("All statistics")!.trigger("click");

    expect(open.value).toBe(false);
    expect(push).not.toHaveBeenCalled();
  });
});

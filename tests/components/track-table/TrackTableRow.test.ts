import ArtworkSpinner from "@/components/ArtworkSpinner.vue";
import TrackTableRow from "@/components/track-table/TrackTableRow.vue";
import { useStartingItems } from "@/composables/useStartingItems";
import { handleMediaItemClick } from "@/helpers/media_item_actions";
import { store } from "@/plugins/store";
import { mount } from "@vue/test-utils";
import { nextTick } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { track } from "../../fixtures/track";

vi.mock("@/plugins/api", () => {
  const api = { providers: {} };
  return { api, default: api };
});

vi.mock("@/helpers/media_item_actions", () => ({
  handleMediaItemClick: vi.fn(),
  handleMenuBtnClick: vi.fn(),
  handlePlayBtnClick: vi.fn(),
}));

vi.mock("@/plugins/auth", () => ({
  authManager: { hasScope: () => true },
}));

vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));

const item = track();

function mountRow(showCheckboxes: boolean, isSelected = false) {
  return mount(TrackTableRow, {
    props: {
      item,
      index: 0,
      columns: ["number", "title"],
      showCheckboxes,
      isSelected,
    },
    global: {
      directives: { hold: {} },
      stubs: {
        FavoriteButton: true,
        MediaItemThumb: true,
        NowPlayingBadge: true,
        RowPlayButton: true,
        TrackTableLinks: true,
      },
    },
  });
}

describe("TrackTableRow click", () => {
  beforeEach(() => vi.mocked(handleMediaItemClick).mockClear());

  it("opens the track outside selection mode", async () => {
    const wrapper = mountRow(false);

    await wrapper.trigger("click");

    expect(handleMediaItemClick).toHaveBeenCalledOnce();
    expect(wrapper.emitted("select")).toBeUndefined();
  });

  it.each([false, true])(
    "toggles the selection in selection mode (selected: %s)",
    async (isSelected) => {
      const wrapper = mountRow(true, isSelected);

      await wrapper.trigger("click");

      expect(wrapper.emitted("select")).toEqual([[item, !isSelected]]);
      expect(handleMediaItemClick).not.toHaveBeenCalled();
    },
  );
});

describe("TrackTableRow of a track that is starting", () => {
  it("shows its progress until it plays", async () => {
    const wrapper = mountRow(false);
    const playButton = wrapper.getComponent({ name: "RowPlayButton" });
    expect(playButton.props("disabled")).toBe(false);

    const done = useStartingItems().markStarting([item.uri]);
    await nextTick();
    expect(wrapper.attributes("aria-busy")).toBe("true");
    expect(wrapper.findComponent(ArtworkSpinner).exists()).toBe(true);
    expect(playButton.props("disabled")).toBe(true);

    done();
    await nextTick();
    expect(wrapper.findComponent(ArtworkSpinner).exists()).toBe(false);
  });
});

describe("TrackTableRow of the item menu", () => {
  afterEach(() => {
    store.contextMenuItemUri = undefined;
  });

  it("stays marked, also under the pointer, while its item's menu is in use", async () => {
    const wrapper = mountRow(false);
    expect(wrapper.classes()).toContain("hover:bg-accent");

    store.contextMenuItemUri = item.uri;
    await nextTick();

    expect(wrapper.classes()).toEqual(
      expect.arrayContaining(["bg-primary/10", "hover:bg-primary/15"]),
    );
    expect(wrapper.classes()).not.toContain("hover:bg-accent");
  });

  it("leaves the row of another item alone", async () => {
    const wrapper = mountRow(false);

    store.contextMenuItemUri = "library://track/other";
    await nextTick();

    expect(wrapper.classes()).not.toContain("bg-primary/10");
  });
});

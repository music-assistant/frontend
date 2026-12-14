import QueueContextBar from "@/layouts/default/PlayerOSD/QueueContextBar.vue";
import { MediaType, type ItemMapping } from "@/plugins/api/interfaces";
import router from "@/plugins/router";
import { store } from "@/plugins/store";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { itemMapping } from "../fixtures/itemMapping";

const dynamicModeActive = ref(false);
const sources = ref<ItemMapping[]>([]);

vi.mock("@/layouts/default/PlayerOSD/useQueueModes", () => ({
  useQueueModes: () => ({ dynamicModeActive, sources }),
}));
vi.mock("@/plugins/router", () => ({
  default: {
    hasRoute: (name: string) => name !== MediaType.FOLDER,
    push: vi.fn(),
  },
}));
vi.mock("@/plugins/store", () => ({ store: { showFullscreenPlayer: true } }));

enableAutoUnmount(afterEach);

const album = (itemId: string, overrides: Partial<ItemMapping> = {}) =>
  itemMapping({ item_id: itemId, name: `Album ${itemId}`, ...overrides });

function mountBar(containers: ItemMapping[]) {
  return mount(QueueContextBar, { props: { containers } });
}

describe("QueueContextBar", () => {
  beforeEach(() => {
    dynamicModeActive.value = false;
    sources.value = [];
    store.showFullscreenPlayer = true;
    vi.mocked(router.push).mockClear();
  });

  it("names what the queue plays from", () => {
    const wrapper = mountBar([album("1"), album("2")]);

    expect(wrapper.text()).toContain("Playing from");
    expect(wrapper.findAll("button").map((chip) => chip.text())).toEqual([
      "Album 1",
      "Album 2",
    ]);
  });

  it("shows three containers and counts the rest", () => {
    const wrapper = mountBar(["1", "2", "3", "4", "5"].map((id) => album(id)));

    expect(wrapper.findAll("button")).toHaveLength(3);
    const more = wrapper.findAll("span").find((chip) => chip.text() === "+2");
    expect(more?.attributes("title")).toBe("Album 4, Album 5");
  });

  it("names the sources of an endless mix instead of the containers", () => {
    dynamicModeActive.value = true;
    sources.value = [album("mix", { media_type: MediaType.PLAYLIST })];

    const wrapper = mountBar([album("1")]);

    expect(wrapper.text()).toContain("Endless mix of");
    expect(wrapper.findAll("button").map((chip) => chip.text())).toEqual([
      "Album mix",
    ]);
  });

  it("opens a container and closes the fullscreen player", async () => {
    const wrapper = mountBar([album("1", { provider: "spotify--a" })]);

    await wrapper.get("button").trigger("click");

    expect(store.showFullscreenPlayer).toBe(false);
    expect(router.push).toHaveBeenCalledWith({
      name: MediaType.ALBUM,
      params: { itemId: "1", provider: "spotify--a" },
    });
  });

  it("names a container without a details page without linking it", () => {
    const wrapper = mountBar([
      album("music", { media_type: MediaType.FOLDER, name: "Music" }),
    ]);

    expect(wrapper.find("button").exists()).toBe(false);
    expect(wrapper.text()).toContain("Music");
  });

  it("renders nothing without anything to name", () => {
    expect(mountBar([]).html()).toBe("<!--v-if-->");
  });
});

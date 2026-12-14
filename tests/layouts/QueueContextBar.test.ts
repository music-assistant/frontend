import QueueContextBar from "@/layouts/default/PlayerOSD/QueueContextBar.vue";
import { MediaType, type ItemMapping } from "@/plugins/api/interfaces";
import router from "@/plugins/router";
import { store } from "@/plugins/store";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest";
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

function mountBar(containers: ItemMapping[], attachTo?: HTMLElement) {
  return mount(QueueContextBar, { props: { containers }, attachTo });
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
    expect(wrapper.get("button").text()).toBe("Album 1, Album 2");
  });

  it("lists every container in a menu and opens the picked one", async () => {
    // the menu content is portaled to the body, so the bar has to live there
    const host = document.body.appendChild(document.createElement("div"));
    onTestFinished(() => host.remove());
    const wrapper = mountBar(
      [
        ...["1", "2", "3", "4"].map((id) => album(id)),
        album("5", { media_type: MediaType.FOLDER }),
      ],
      host,
    );

    await wrapper.get("button").trigger("keydown", { key: "Enter" });
    await flushPromises();

    const items = [
      ...document.querySelectorAll<HTMLElement>("[role=menuitem]"),
    ];
    expect(items.map((item) => item.textContent?.trim())).toEqual([
      "Album 1",
      "Album 2",
      "Album 3",
      "Album 4",
      "Album 5",
    ]);
    // a folder has no details page to link to
    expect(
      items.map((item) => item.getAttribute("aria-disabled") === "true"),
    ).toEqual([false, false, false, false, true]);

    items[3].click();
    await flushPromises();

    expect(store.showFullscreenPlayer).toBe(false);
    expect(router.push).toHaveBeenCalledWith({
      name: MediaType.ALBUM,
      params: { itemId: "4", provider: "library" },
    });
  });

  it("names the sources of an endless mix instead of the containers", () => {
    dynamicModeActive.value = true;
    sources.value = [album("mix", { media_type: MediaType.PLAYLIST })];

    const wrapper = mountBar([album("1")]);

    expect(wrapper.text()).toContain("Endless mix of");
    expect(wrapper.get("button").text()).toBe("Album mix");
  });

  it("opens a single container directly and closes the fullscreen player", async () => {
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

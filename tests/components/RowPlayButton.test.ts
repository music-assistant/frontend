import ArtworkSpinner from "@/components/ArtworkSpinner.vue";
import RowPlayButton from "@/components/RowPlayButton.vue";
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { track } from "../fixtures/track";

vi.mock("@/plugins/auth", () => ({
  authManager: { hasScope: () => true },
}));

// a screen that hovers, or a touch screen where nothing does
function onScreen(touch: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: query === "(hover: none)" && touch,
      addEventListener: () => {},
      removeEventListener: () => {},
    })),
  );
}

const mountButton = (overlay: boolean) =>
  mount(RowPlayButton, {
    props: { label: "play One", overlay },
  });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("RowPlayButton", () => {
  // the overlay shows on hover, the row's own button where nothing hovers
  it.each([
    [true, false, true],
    [true, true, false],
    [false, false, false],
    [false, true, true],
  ])("overlay %s, touch screen %s: shown %s", async (overlay, touch, shown) => {
    onScreen(touch);
    const wrapper = mountButton(overlay);
    // the media query is read once mounted
    await flushPromises();
    const button = wrapper.find("button");

    expect(button.exists()).toBe(shown);
    if (shown) expect(button.attributes("aria-label")).toBe("play One");
  });

  it("plays without the click reaching the row", async () => {
    onScreen(false);
    const rowClicked = vi.fn();
    const wrapper = mount(
      {
        components: { RowPlayButton },
        template:
          '<div @click="rowClicked"><RowPlayButton label="play One" overlay @click="played" /></div>',
        methods: { rowClicked, played: vi.fn() },
      },
      { attachTo: document.body },
    );

    await wrapper.get("button").trigger("click");

    expect(wrapper.findComponent(RowPlayButton).emitted("click")).toHaveLength(
      1,
    );
    expect(rowClicked).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it.each([
    { screen: "mouse", touch: false },
    { screen: "touch", touch: true },
  ])(
    "shows progress and takes a press without playing while its item is starting ($screen)",
    async ({ touch }) => {
      onScreen(touch);
      const played = vi.fn();
      const rowClicked = vi.fn();
      const wrapper = mount(
        {
          components: { RowPlayButton },
          template: `<div @click="rowClicked"><RowPlayButton label="play One" :overlay="${!touch}" starting @click="played" /></div>`,
          methods: { rowClicked, played },
        },
        { attachTo: document.body },
      );
      await flushPromises();
      const button = wrapper.get("button");

      await button.trigger("click");

      expect(button.find(".animate-spin").exists()).toBe(true);
      // it stays in sight when the pointer leaves the row
      expect(button.classes()).not.toContain("opacity-0");
      expect(button.attributes("aria-disabled")).toBe("true");
      // a disabled button lets the press through to the row
      expect(button.attributes("disabled")).toBeUndefined();
      expect(played).not.toHaveBeenCalled();
      expect(rowClicked).not.toHaveBeenCalled();
      wrapper.unmount();
    },
  );

  it("shows progress on the artwork where a tap on the row plays it", async () => {
    onScreen(true);
    const wrapper = mount(RowPlayButton, {
      props: { label: "play One", overlay: true, item: track() },
    });
    await flushPromises();
    expect(wrapper.findComponent(ArtworkSpinner).exists()).toBe(false);

    await wrapper.setProps({ starting: true });
    expect(wrapper.findComponent(ArtworkSpinner).exists()).toBe(true);
    expect(wrapper.find("button").exists()).toBe(false);
  });
});

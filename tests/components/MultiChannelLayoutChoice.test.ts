import MultiChannelLayoutChoice from "@/components/MultiChannelLayoutChoice.vue";
import type { MultiChannelLayouts } from "@/helpers/multi_channel";
import { ChannelLayout } from "@/plugins/api/interfaces";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STEREO_LAYOUTS, WIDE_LAYOUTS } from "../fixtures/multiChannelLayouts";

vi.mock("@/plugins/api", () => ({ api: {}, default: {} }));

vi.mock("@/helpers/players", () => ({
  getChannelLayoutLabel: (layout: ChannelLayout) => `layout ${layout}`,
}));

// the select is the real one: its options, texts and keys are what this proves
function mountChoice(
  layouts: MultiChannelLayouts,
  modelValue: ChannelLayout,
  disabled = false,
) {
  return mount(MultiChannelLayoutChoice, {
    props: { layouts, modelValue, disabled },
    attachTo: document.body,
  });
}

describe("MultiChannelLayoutChoice", () => {
  enableAutoUnmount(afterEach);

  beforeEach(() => {
    // the select scrolls to the layout picked, which happy-dom has no layout for
    vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("shows the name of the layout picked, without its speakers", async () => {
    const wrapper = mountChoice(WIDE_LAYOUTS, ChannelLayout.LAYOUT_5_1);
    await flushPromises();
    expect(trigger(wrapper).text()).toBe("layout 5.1");

    await wrapper.setProps({ modelValue: ChannelLayout.LAYOUT_7_1 });
    expect(trigger(wrapper).text()).toBe("layout 7.1");
  });

  it("is named by its label", () => {
    const wrapper = mountChoice(WIDE_LAYOUTS, ChannelLayout.STEREO);

    const label = wrapper.get("label");
    expect(label.text()).toBe("Layout");
    expect(trigger(wrapper).attributes("id")).toBe(label.attributes("for"));
  });

  it("offers every layout with its speakers and marks the one picked", async () => {
    const wrapper = mountChoice(WIDE_LAYOUTS, ChannelLayout.LAYOUT_3_0);
    await openWithKeyboard(wrapper);

    expect(options().map(nameOf)).toEqual(
      Object.keys(WIDE_LAYOUTS).map((layout) => `layout ${layout}`),
    );
    const picked = options().filter(
      (option) => option.getAttribute("aria-selected") === "true",
    );
    expect(picked.map(nameOf)).toEqual(["layout 3.0"]);
    expect(speakersOf(picked[0])).toBe("Left, Right, Center");
  });

  it("offers the layouts up to 2.1 by their name alone", async () => {
    const wrapper = mountChoice(STEREO_LAYOUTS, ChannelLayout.STEREO);
    await openWithKeyboard(wrapper);

    expect(options().map((option) => option.textContent?.trim())).toEqual([
      "layout stereo",
      "layout 2.1",
      "layout 1.1",
    ]);
  });

  it("picks a layout with the keyboard", async () => {
    const wrapper = mountChoice(WIDE_LAYOUTS, ChannelLayout.STEREO);
    await openWithKeyboard(wrapper);

    const option = options().find((item) => nameOf(item) === "layout 5.1")!;
    option.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    await flushPromises();

    expect(wrapper.emitted("update:modelValue")).toEqual([
      [ChannelLayout.LAYOUT_5_1],
    ]);
    expect(options()).toEqual([]);
  });

  it("does not open while it is disabled", async () => {
    const wrapper = mountChoice(WIDE_LAYOUTS, ChannelLayout.STEREO, true);
    await openWithKeyboard(wrapper);

    expect(options()).toEqual([]);
  });
});

function trigger(wrapper: ReturnType<typeof mountChoice>) {
  return wrapper.get('[role="combobox"]');
}

async function openWithKeyboard(wrapper: ReturnType<typeof mountChoice>) {
  await trigger(wrapper).trigger("keydown", { key: "Enter" });
  await flushPromises();
}

/** The options on screen, which the select puts outside the component. */
function options(): Element[] {
  return [...document.querySelectorAll('[role="option"]')];
}

function speakersOf(option: Element): string | undefined {
  return option
    .querySelector('[data-testid="multi-channel-layout-speakers"]')
    ?.textContent?.trim();
}

function nameOf(option: Element): string {
  const text = option.textContent ?? "";
  return text.replace(speakersOf(option) ?? "", "").trim();
}

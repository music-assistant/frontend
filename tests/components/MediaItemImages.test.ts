import MediaItemImages from "@/components/MediaItemImages.vue";
import type { ContextMenuItem } from "@/helpers/context_menu_item";
import { ImageType, type MediaItemImage } from "@/plugins/api/interfaces";
import { mount } from "@vue/test-utils";
import type { DirectiveBinding } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { emitEvent } = vi.hoisted(() => ({ emitEvent: vi.fn() }));
vi.mock("@/plugins/eventbus", () => ({ eventbus: { emit: emitEvent } }));
vi.mock("@/plugins/api", () => ({
  api: { getProvider: (id: string) => ({ name: id }) },
}));
vi.mock("@/helpers/utils", () => ({
  getMediaItemImageUrl: (image: MediaItemImage, size?: number) =>
    image.path ? `${image.path}?size=${size ?? 0}` : "",
}));

const ToolbarStub = { emits: ["title-clicked"], template: "<div />" };
const images: MediaItemImage[] = [
  {
    type: ImageType.THUMB,
    path: "first",
    provider: "one",
    remotely_accessible: true,
  },
  {
    type: ImageType.THUMB,
    path: "second",
    provider: "two",
    remotely_accessible: true,
  },
  {
    type: ImageType.DISCART,
    path: "disc",
    provider: "three",
    remotely_accessible: true,
  },
];
let holdHandlers: Array<(event: Event) => void>;

async function mountImages(modelValue = images) {
  const wrapper = mount(MediaItemImages, {
    props: { modelValue },
    global: {
      mocks: { $t: (key: string) => key },
      directives: {
        hold: {
          mounted: (_el: Element, binding: DirectiveBinding) => {
            holdHandlers.push(binding.value);
          },
        },
      },
      stubs: {
        Toolbar: ToolbarStub,
        Spinner: { template: '<span role="status" />' },
      },
    },
  });
  wrapper.findComponent(ToolbarStub).vm.$emit("title-clicked");
  await wrapper.vm.$nextTick();
  return wrapper;
}

describe("MediaItemImages", () => {
  afterEach(() => vi.restoreAllMocks());
  beforeEach(() => {
    holdHandlers = [];
    vi.clearAllMocks();
  });

  it("groups images by type, marking the first of each group as primary", async () => {
    const wrapper = await mountImages();
    expect(wrapper.findAll("button")).toHaveLength(3);
    expect(
      wrapper.findAll('[aria-label="tooltip.primary_image"]'),
    ).toHaveLength(2);
    expect(
      wrapper.findAll("img").map((image) => image.attributes("src")),
    ).toEqual(["first?size=256", "second?size=256", "disc?size=256"]);

    await wrapper.findAll("img")[0].trigger("load");
    await wrapper.findAll("img")[1].trigger("error");
    expect(wrapper.findAll('[role="status"]')).toHaveLength(1);
  });

  it("does not show a loading spinner when an image URL is empty", async () => {
    const wrapper = await mountImages([{ ...images[0], path: "" }]);

    expect(wrapper.find("img").exists()).toBe(false);
    expect(wrapper.find('[role="status"]').exists()).toBe(false);
  });

  it("offers the selected image as primary without losing other images", async () => {
    const wrapper = await mountImages();
    await wrapper.findAll("button")[1].trigger("contextmenu", {
      clientX: 24,
      clientY: 42,
    });
    const menu = emitEvent.mock.calls[0][1] as {
      posX: number;
      posY: number;
      items: ContextMenuItem[];
    };
    expect([menu.posX, menu.posY]).toEqual([24, 42]);
    menu.items[0].action?.();
    expect(wrapper.emitted("update:modelValue")?.[0]).toEqual([
      [images[1], images[0], images[2]],
    ]);
  });

  it("does not open the image when a touch hold opens its menu", async () => {
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    const wrapper = await mountImages();
    const button = wrapper.findAll("button")[0];
    await button.trigger("touchstart");
    holdHandlers[0](new Event("touchstart"));
    await button.trigger("click");
    expect(emitEvent).toHaveBeenCalledWith("contextmenu", expect.any(Object));
    expect(open).not.toHaveBeenCalled();
  });
});

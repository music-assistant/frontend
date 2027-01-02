import AddManualLink from "@/components/AddManualLink.vue";
import { type Radio, MediaType } from "@/plugins/api/interfaces";
import { i18n } from "@/plugins/i18n";
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

const apiMock = vi.hoisted(() => ({
  getRadio: vi.fn(),
  addItemToLibrary: vi.fn(),
}));

vi.mock("@/plugins/api", () => ({ api: apiMock, default: apiMock }));
vi.mock("@/plugins/store", () => ({ store: {} }));

const slot = { template: "<div><slot /></div>" };

describe("AddManualLink", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("drops the spaces around pasted links", async () => {
    apiMock.getRadio.mockResolvedValue({
      name: "My Radio",
      metadata: {},
    } as Radio);
    apiMock.addItemToLibrary.mockResolvedValue(undefined);
    const wrapper = mount(AddManualLink, {
      props: { modelValue: true, type: MediaType.RADIO },
      global: {
        plugins: [i18n],
        stubs: {
          Dialog: slot,
          DialogContent: slot,
          DialogHeader: slot,
          DialogTitle: slot,
          DialogFooter: slot,
        },
      },
    });

    const url = wrapper.find('input[name="url"]');
    await url.setValue(" http://example.com/live.mp3  ");
    await url.trigger("blur");
    await flushPromises();
    await wrapper
      .find('input[name="image"]')
      .setValue(" http://example.com/cover.jpg ");
    await wrapper.find("form").trigger("submit");
    await flushPromises();

    expect(apiMock.getRadio).toHaveBeenCalledWith(
      "http://example.com/live.mp3",
      "builtin",
    );
    const [added] = apiMock.addItemToLibrary.mock.calls[0];
    expect(added.metadata.images[0].path).toBe("http://example.com/cover.jpg");
  });
});

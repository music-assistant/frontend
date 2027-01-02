import AddAmbientSoundDialog from "@/components/AddAmbientSoundDialog.vue";
import { i18n } from "@/plugins/i18n";
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

const apiMock = vi.hoisted(() => ({ addAmbientSound: vi.fn() }));

vi.mock("@/plugins/api", () => ({
  api: apiMock,
  default: apiMock,
  ApiCommandError: class extends Error {},
}));
vi.mock("@/plugins/store", () => ({ store: {} }));

const slot = { template: "<div><slot /></div>" };

describe("AddAmbientSoundDialog", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("drops the spaces around a pasted link", async () => {
    apiMock.addAmbientSound.mockResolvedValue(undefined);
    const wrapper = mount(AddAmbientSoundDialog, {
      props: { modelValue: true },
      global: {
        plugins: [i18n],
        stubs: {
          Dialog: slot,
          DialogContent: slot,
          DialogDescription: slot,
          DialogHeader: slot,
          DialogTitle: slot,
          DialogFooter: slot,
        },
      },
    });

    await wrapper
      .find('input[name="url"]')
      .setValue(" http://example.com/rain.mp3  ");
    await wrapper.find('input[name="name"]').setValue("Rain ");
    await wrapper.find("form").trigger("submit");
    await flushPromises();

    expect(apiMock.addAmbientSound).toHaveBeenCalledWith(
      "http://example.com/rain.mp3",
      "Rain",
    );
  });
});

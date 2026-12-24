import MediaSearch from "@/components/MediaSearch.vue";
import ProviderPagePickerDialog from "@/components/ProviderPagePickerDialog.vue";
import {
  MediaType,
  type MediaItemTypeOrItemMapping,
} from "@/plugins/api/interfaces";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

const { storeMock } = vi.hoisted(() => ({
  storeMock: { dialogActive: false },
}));

vi.mock("@/plugins/store", () => ({ store: storeMock }));
vi.mock("@/plugins/i18n", () => ({
  $t: (key: string, values: unknown[] = []) =>
    values.length ? `${key}:${values.join(",")}` : key,
}));
vi.mock("@/components/MediaSearch.vue", async () => {
  const { defineComponent } = await import("vue");
  return {
    default: defineComponent({
      name: "MediaSearch",
      props: {
        inputId: { type: String, default: "" },
        allowedMediaTypes: { type: Array, default: () => [] },
        excludeUris: { type: Array, default: () => [] },
      },
      emits: ["select"],
      template: "<input />",
    }),
  };
});

const passthroughStub = { template: "<div><slot /></div>" };
// the real dialog only mounts its content while it is open, so the stub does too
const DialogStub = {
  props: ["open"],
  emits: ["update:open"],
  template: `<div v-if="open"><slot /></div>`,
};

const item = (id: number, mediaType = MediaType.TRACK) =>
  ({
    item_id: String(id),
    provider: "library",
    name: `Item ${id}`,
    uri: `library://${mediaType}/${id}`,
    media_type: mediaType,
  }) as MediaItemTypeOrItemMapping;

const mountDialog = (multiple = false) =>
  mount(ProviderPagePickerDialog, {
    props: {
      open: true,
      domain: "demo",
      label: "Story builder",
      mediaTypes: [MediaType.TRACK, MediaType.ALBUM],
      multiple,
    },
    global: {
      mocks: { $t: (key: string) => key },
      stubs: {
        Dialog: DialogStub,
        DialogContent: passthroughStub,
        DialogDescription: passthroughStub,
        DialogFooter: passthroughStub,
        DialogHeader: passthroughStub,
        DialogTitle: passthroughStub,
        ProviderIcon: true,
      },
    },
  });

describe("ProviderPagePickerDialog", () => {
  enableAutoUnmount(afterEach);

  const button = (wrapper: ReturnType<typeof mountDialog>, text: string) =>
    wrapper.findAll("button").find((found) => found.text() === text)!;
  const select = (wrapper: ReturnType<typeof mountDialog>, chosen: unknown) =>
    wrapper.getComponent(MediaSearch).vm.$emit("select", chosen);

  it("searches the allowed types, headed with the page's label", () => {
    const wrapper = mountDialog();

    expect(wrapper.text()).toContain("Story builder");
    expect(
      wrapper.getComponent(MediaSearch).props("allowedMediaTypes"),
    ).toEqual([MediaType.TRACK, MediaType.ALBUM]);
    expect(storeMock.dialogActive).toBe(true);
  });

  it("adds the uri of the search result the user chose", async () => {
    const wrapper = mountDialog();
    expect(button(wrapper, "add").attributes("disabled")).toBeDefined();

    await select(wrapper, item(1));
    await select(wrapper, item(2));
    await button(wrapper, "add").trigger("click");

    expect(wrapper.emitted("done")).toEqual([[["library://track/2"]]]);
  });

  it("adds every chosen item when the page picks several, less the removed ones", async () => {
    const wrapper = mountDialog(true);

    await select(wrapper, item(1));
    await select(wrapper, item(2, MediaType.ALBUM));
    await select(wrapper, item(3));
    expect(wrapper.getComponent(MediaSearch).props("excludeUris")).toEqual([
      "library://track/1",
      "library://album/2",
      "library://track/3",
    ]);
    await wrapper
      .find('[aria-label="provider_pages.pick_remove:Item 2"]')
      .trigger("click");
    await button(wrapper, "add").trigger("click");

    expect(wrapper.emitted("done")).toEqual([
      [["library://track/1", "library://track/3"]],
    ]);
  });

  it("adds nothing when the user cancels or closes it", async () => {
    const wrapper = mountDialog();
    await select(wrapper, item(1));

    await button(wrapper, "cancel").trigger("click");
    wrapper.getComponent(DialogStub).vm.$emit("update:open", false);

    expect(wrapper.emitted("done")).toEqual([[[]], [[]]]);
  });

  it("starts empty each time it opens", async () => {
    const wrapper = mountDialog();
    await select(wrapper, item(1));

    await wrapper.setProps({ open: false });
    expect(storeMock.dialogActive).toBe(false);
    await wrapper.setProps({ open: true });

    expect(wrapper.text()).toContain("provider_pages.pick_nothing");
    expect(wrapper.text()).not.toContain("Item 1");
  });
});

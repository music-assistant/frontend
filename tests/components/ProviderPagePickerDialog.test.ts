import MediaSearch from "@/components/MediaSearch.vue";
import ProviderPagePickerDialog from "@/components/ProviderPagePickerDialog.vue";
import { MediaType } from "@/plugins/api/interfaces";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { album } from "../fixtures/album";
import { artist } from "../fixtures/artist";
import { track } from "../fixtures/track";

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

    await select(wrapper, track({ item_id: "1" }));
    await select(wrapper, track({ item_id: "2" }));
    await button(wrapper, "add").trigger("click");

    expect(wrapper.emitted("done")).toEqual([[["library://track/2"]]]);
  });

  it("shows each chosen item with its type and artists", async () => {
    const wrapper = mountDialog(true);

    await select(
      wrapper,
      track({
        name: "Lullaby",
        artists: [
          artist({ name: "Artist A" }),
          artist({ item_id: "2", name: "Artist B" }),
        ],
      }),
    );
    await select(wrapper, album({ name: "Bedtime" }));

    expect(wrapper.findAll("strong").map((name) => name.text())).toEqual([
      "Lullaby",
      "Bedtime",
    ]);
    expect(wrapper.findAll("small").map((line) => line.text())).toEqual([
      "track • Artist A | Artist B",
      "album",
    ]);
  });

  it("adds every chosen item when the page picks several, less the removed ones", async () => {
    const wrapper = mountDialog(true);

    await select(wrapper, track({ item_id: "1" }));
    await select(wrapper, album({ item_id: "2", name: "Album 2" }));
    await select(wrapper, track({ item_id: "3" }));
    expect(wrapper.getComponent(MediaSearch).props("excludeUris")).toEqual([
      "library://track/1",
      "library://album/2",
      "library://track/3",
    ]);
    await wrapper
      .find('[aria-label="provider_pages.pick_remove:Album 2"]')
      .trigger("click");
    await button(wrapper, "add").trigger("click");

    expect(wrapper.emitted("done")).toEqual([
      [["library://track/1", "library://track/3"]],
    ]);
  });

  it("adds nothing when the user cancels or closes it", async () => {
    const wrapper = mountDialog();
    await select(wrapper, track());

    await button(wrapper, "cancel").trigger("click");
    wrapper.getComponent(DialogStub).vm.$emit("update:open", false);

    expect(wrapper.emitted("done")).toEqual([[[]], [[]]]);
  });

  it("starts empty each time it opens", async () => {
    const wrapper = mountDialog();
    await select(wrapper, track({ name: "Lullaby" }));

    await wrapper.setProps({ open: false });
    expect(storeMock.dialogActive).toBe(false);
    await wrapper.setProps({ open: true });

    expect(wrapper.text()).toContain("provider_pages.pick_nothing");
    expect(wrapper.text()).not.toContain("Lullaby");
  });
});

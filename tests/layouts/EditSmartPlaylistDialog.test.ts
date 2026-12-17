import EditSmartPlaylistDialog from "@/layouts/default/EditSmartPlaylistDialog.vue";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { playlist } from "../fixtures/playlist";
import { providerMapping } from "../fixtures/providerMapping";

const { apiMock, toastMock } = vi.hoisted(() => ({
  apiMock: {
    getSmartPlaylistRules: vi.fn(),
    getLibraryPlaylists: vi.fn(),
    getPlaylist: vi.fn(),
    updateSmartPlaylistRules: vi.fn(),
    updatePlaylist: vi.fn(),
  },
  toastMock: { error: vi.fn(), success: vi.fn() },
}));

vi.mock("@/plugins/api", () => ({ default: apiMock }));
vi.mock("vue-sonner", () => ({ toast: toastMock }));
vi.mock(
  "@/components/smart_playlist/SmartPlaylistTrackCountDisplay.vue",
  () => ({
    default: { template: "<div />" },
  }),
);
vi.mock("@/components/smart_playlist/SmartPlaylistRulesForm.vue", async () => {
  const { defineComponent, ref } = await import("vue");
  return {
    default: defineComponent({
      name: "SmartPlaylistRulesFormStub",
      props: {
        initialSourcePlaylistDynamics: { type: Object, required: true },
      },
      setup(_props, { expose }) {
        expose({
          validate: () => [],
          getFinalRules: () => ({ preserve_source_order: true }),
          hasChanges: ref(true),
          mode: ref("sources"),
        });
        return () => null;
      },
    }),
  };
});

enableAutoUnmount(afterEach);

beforeEach(() => {
  vi.clearAllMocks();
  document.body.innerHTML = "";
  apiMock.getSmartPlaylistRules.mockResolvedValue({
    genre_ids: [],
    artist_ids: [],
    album_ids: [],
    source_uris: ["library://playlist/501"],
  });
});

describe("EditSmartPlaylistDialog", () => {
  it("loads saved playlist state from later library pages", async () => {
    apiMock.getSmartPlaylistRules.mockResolvedValue({
      genre_ids: [],
      artist_ids: [],
      album_ids: [],
      source_uris: ["library://playlist/501", "service://playlist/external"],
    });
    apiMock.getLibraryPlaylists
      .mockResolvedValueOnce(
        Array.from({ length: 500 }, (_, i) => playlist({ item_id: String(i) })),
      )
      .mockResolvedValueOnce([
        playlist({ item_id: "501", is_dynamic: true }),
        playlist({
          item_id: "502",
          is_dynamic: false,
          provider_mappings: [
            providerMapping({
              item_id: "external",
              provider_domain: "service",
              provider_instance: "service--one",
            }),
          ],
        }),
      ]);
    const wrapper = mount(EditSmartPlaylistDialog, {
      props: { open: false, dbPlaylistId: "1", playlist: playlist() },
      attachTo: document.body,
    });
    await wrapper.setProps({ open: true });
    await flushPromises();
    const form = wrapper.findComponent({ name: "SmartPlaylistRulesFormStub" });
    expect(form.props("initialSourcePlaylistDynamics")).toEqual({
      "library://playlist/501": true,
      "service://playlist/external": false,
    });

    expect(apiMock.getLibraryPlaylists).toHaveBeenLastCalledWith(
      undefined,
      undefined,
      500,
      500,
    );
  });

  it("reports an unavailable saved source instead of assuming it is static", async () => {
    apiMock.getLibraryPlaylists.mockResolvedValue([]);
    const wrapper = mount(EditSmartPlaylistDialog, {
      props: { open: false, dbPlaylistId: "1", playlist: playlist() },
      attachTo: document.body,
    });
    await wrapper.setProps({ open: true });
    await flushPromises();
    expect(toastMock.error).toHaveBeenCalledWith(
      "Error: Couldn't load the items.",
    );
    expect(wrapper.emitted("update:open")).toContainEqual([false]);
  });

  it("does not rename the playlist if the server rejects the rules", async () => {
    apiMock.getLibraryPlaylists.mockResolvedValue([
      playlist({ item_id: "501", is_dynamic: false }),
    ]);
    apiMock.updateSmartPlaylistRules.mockRejectedValue(new Error("invalid"));
    const wrapper = mount(EditSmartPlaylistDialog, {
      props: { open: false, dbPlaylistId: "1", playlist: playlist() },
      attachTo: document.body,
    });
    await wrapper.setProps({ open: true });
    await flushPromises();
    const input = document.querySelector<HTMLInputElement>("#sp-edit-name")!;
    input.value = "New name";
    input.dispatchEvent(new Event("input"));
    await flushPromises();
    const save = [...document.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("Save"),
    );
    expect(save).toBeDefined();
    save!.click();
    await flushPromises();
    expect(apiMock.updateSmartPlaylistRules).toHaveBeenCalledOnce();
    expect(apiMock.updatePlaylist).not.toHaveBeenCalled();
    expect(toastMock.error).toHaveBeenCalledWith("Error: invalid");
  });

  it("renames the freshly updated playlist without restoring its old state", async () => {
    apiMock.getLibraryPlaylists.mockResolvedValue([
      playlist({ item_id: "501" }),
    ]);
    apiMock.updateSmartPlaylistRules.mockResolvedValue(undefined);
    apiMock.getPlaylist.mockResolvedValue(
      playlist({
        is_dynamic: false,
        metadata: { description: "Updated rules" },
      }),
    );
    apiMock.updatePlaylist.mockResolvedValue(undefined);
    const wrapper = mount(EditSmartPlaylistDialog, {
      props: {
        open: false,
        dbPlaylistId: "1",
        playlist: playlist({ is_dynamic: true }),
      },
      attachTo: document.body,
    });
    await wrapper.setProps({ open: true });
    await flushPromises();
    const input = document.querySelector<HTMLInputElement>("#sp-edit-name")!;
    input.value = "New name";
    input.dispatchEvent(new Event("input"));
    await flushPromises();
    [...document.querySelectorAll("button")]
      .find((button) => button.textContent?.includes("Save"))!
      .click();
    await flushPromises();
    expect(apiMock.getPlaylist).toHaveBeenCalledWith("1", "library");
    expect(apiMock.updatePlaylist).toHaveBeenCalledWith(
      "1",
      expect.objectContaining({
        name: "New name",
        is_dynamic: false,
        metadata: { description: "Updated rules" },
      }),
      true,
    );
  });
});

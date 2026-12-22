import EditSmartPlaylistDialog from "@/layouts/default/EditSmartPlaylistDialog.vue";
import { ApiCommandError } from "@/plugins/api/errors";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { playlist } from "../fixtures/playlist";

const { apiMock, toastMock, formMock } = vi.hoisted(() => ({
  apiMock: {
    getSmartPlaylistRules: vi.fn(),
    getSmartPlaylistEditRules: vi.fn(),
    cleanSmartPlaylistMissingSources: vi.fn(),
    getLibraryPlaylists: vi.fn(),
    getLibraryItem: vi.fn(),
    getPlaylist: vi.fn(),
    updateSmartPlaylistRules: vi.fn(),
    updatePlaylist: vi.fn(),
  },
  toastMock: { error: vi.fn(), success: vi.fn() },
  formMock: { validate: vi.fn(), getFinalRules: vi.fn(), hasChanges: true },
}));

vi.mock("@/plugins/api", async () => ({
  default: apiMock,
  ...(await import("@/plugins/api/errors")),
}));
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
        initialRules: { type: Object, default: null },
        initialSourceMode: { type: Boolean, default: false },
        initialSourcePlaylistDynamics: { type: Object, required: true },
      },
      setup(_props, { expose }) {
        expose({
          validate: formMock.validate,
          getFinalRules: formMock.getFinalRules,
          hasChanges: ref(formMock.hasChanges),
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
  formMock.validate.mockReturnValue([]);
  formMock.getFinalRules.mockReturnValue({ preserve_source_order: true });
  formMock.hasChanges = true;
  document.body.innerHTML = "";
  apiMock.getLibraryItem
    .mockReset()
    .mockResolvedValue(playlist({ is_dynamic: false }));
  apiMock.getSmartPlaylistRules.mockResolvedValue({
    genre_ids: [],
    artist_ids: [],
    album_ids: [],
    source_uris: ["library://playlist/501"],
  });
});

describe("EditSmartPlaylistDialog", () => {
  it("opens all-hidden sources in source mode and cleans them with a replacement", async () => {
    apiMock.getSmartPlaylistRules.mockRejectedValue(
      new ApiCommandError("No visible sources", 22),
    );
    apiMock.getSmartPlaylistEditRules.mockResolvedValue({
      genre_ids: [],
      artist_ids: [],
      album_ids: [],
      source_uris: [],
    });
    formMock.getFinalRules.mockReturnValue({
      source_uris: ["library://track/10"],
    });
    apiMock.cleanSmartPlaylistMissingSources.mockResolvedValue(undefined);
    const wrapper = mount(EditSmartPlaylistDialog, {
      props: { open: false, dbPlaylistId: "1", playlist: playlist() },
      attachTo: document.body,
    });
    await wrapper.setProps({ open: true });
    await flushPromises();
    expect(apiMock.getSmartPlaylistRules).toHaveBeenCalledWith("1", true);
    expect(apiMock.getSmartPlaylistEditRules).toHaveBeenCalledWith("1", {
      suppressGlobalError: true,
    });
    const form = wrapper.findComponent({ name: "SmartPlaylistRulesFormStub" });
    expect(form.props("initialSourceMode")).toBe(true);
    const clean = [...document.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("Remove deleted sources"),
    );
    expect(clean).toBeDefined();
    clean!.click();
    await flushPromises();
    expect(apiMock.cleanSmartPlaylistMissingSources).toHaveBeenCalledWith(
      "1",
      { source_uris: ["library://track/10"] },
      { suppressGlobalError: true },
    );
    expect(wrapper.emitted("saved")).toHaveLength(1);
    expect(apiMock.updateSmartPlaylistRules).not.toHaveBeenCalled();
  });

  it("does not hide unrelated rule loading errors", async () => {
    apiMock.getSmartPlaylistRules.mockRejectedValue(
      new ApiCommandError("Network error", 1),
    );
    const wrapper = mount(EditSmartPlaylistDialog, {
      props: { open: false, dbPlaylistId: "1", playlist: playlist() },
      attachTo: document.body,
    });
    await wrapper.setProps({ open: true });
    await flushPromises();
    expect(apiMock.getSmartPlaylistEditRules).not.toHaveBeenCalled();
    expect(toastMock.error).toHaveBeenCalledWith("Network error");
    expect(wrapper.emitted("update:open")).toContainEqual([false]);
  });

  it("uses playlist state from the server without scanning the library", async () => {
    apiMock.getSmartPlaylistRules.mockResolvedValue({
      genre_ids: [],
      artist_ids: [],
      album_ids: [],
      source_uris: ["library://playlist/501", "service://playlist/external"],
    });
    apiMock.getLibraryItem
      .mockResolvedValueOnce(playlist({ is_dynamic: true }))
      .mockResolvedValueOnce(playlist({ is_dynamic: false }));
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

    expect(apiMock.getLibraryPlaylists).not.toHaveBeenCalled();
    expect(apiMock.getLibraryItem).toHaveBeenCalledWith(
      "playlist",
      "501",
      "library",
      { suppressGlobalError: true },
    );
    expect(apiMock.getLibraryItem).toHaveBeenCalledWith(
      "playlist",
      "external",
      "service",
      { suppressGlobalError: true },
    );
  });

  it("opens with unavailable sources while retaining known playlist state", async () => {
    apiMock.getSmartPlaylistRules.mockResolvedValue({
      genre_ids: [],
      artist_ids: [],
      album_ids: [],
      source_uris: ["library://playlist/501", "library://playlist/502"],
    });
    apiMock.getLibraryItem
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(playlist({ is_dynamic: false }));
    const wrapper = mount(EditSmartPlaylistDialog, {
      props: { open: false, dbPlaylistId: "1", playlist: playlist() },
      attachTo: document.body,
    });
    await wrapper.setProps({ open: true });
    await flushPromises();
    const form = wrapper.findComponent({ name: "SmartPlaylistRulesFormStub" });
    expect(form.props("initialRules").source_uris).toEqual([
      "library://playlist/501",
      "library://playlist/502",
    ]);
    expect(form.props("initialSourcePlaylistDynamics")).toEqual({
      "library://playlist/502": false,
    });
    expect(toastMock.error).not.toHaveBeenCalled();
    expect(wrapper.emitted("update:open")).toBeUndefined();
  });

  it("keeps the editor open when one playlist lookup fails", async () => {
    apiMock.getSmartPlaylistRules.mockResolvedValue({
      genre_ids: [],
      artist_ids: [],
      album_ids: [],
      source_uris: ["library://playlist/501", "library://playlist/502"],
    });
    apiMock.getLibraryItem
      .mockRejectedValueOnce(new Error("network error"))
      .mockResolvedValueOnce(playlist({ is_dynamic: false }));
    const wrapper = mount(EditSmartPlaylistDialog, {
      props: { open: false, dbPlaylistId: "1", playlist: playlist() },
      attachTo: document.body,
    });
    await wrapper.setProps({ open: true });
    await flushPromises();
    expect(toastMock.error).toHaveBeenCalledWith("Error: network error");
    expect(wrapper.emitted("update:open")).toBeUndefined();
    const form = wrapper.findComponent({ name: "SmartPlaylistRulesFormStub" });
    expect(form.props("initialSourcePlaylistDynamics")).toEqual({
      "library://playlist/502": false,
    });
  });

  it("does not rename the playlist if the server rejects the rules", async () => {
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

  it("allows renaming without validating unchanged rules", async () => {
    formMock.hasChanges = false;
    formMock.validate.mockReturnValue(["unavailable"]);
    apiMock.updatePlaylist.mockResolvedValue(undefined);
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
    [...document.querySelectorAll("button")]
      .find((button) => button.textContent?.includes("Save"))!
      .click();
    await flushPromises();
    expect(formMock.validate).not.toHaveBeenCalled();
    expect(apiMock.updateSmartPlaylistRules).not.toHaveBeenCalled();
    expect(apiMock.updatePlaylist).toHaveBeenCalledOnce();
  });

  it("renames the freshly updated playlist without restoring its old state", async () => {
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

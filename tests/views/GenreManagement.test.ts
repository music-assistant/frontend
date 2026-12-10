import GenreRestorePanel from "@/components/genre/GenreRestorePanel.vue";
import SettingsPageHeader from "@/components/settings/SettingsPageHeader.vue";
import GenreManagement from "@/views/settings/GenreManagement.vue";
import {
  enableAutoUnmount,
  flushPromises,
  shallowMount,
} from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { apiMock, hasScopeMock } = vi.hoisted(() => ({
  apiMock: { getCoreConfigValue: vi.fn() },
  hasScopeMock: vi.fn(),
}));

vi.mock("@/plugins/api", () => ({ api: apiMock, default: apiMock }));
vi.mock("@/plugins/auth", () => ({
  authManager: { hasScope: hasScopeMock },
}));
vi.mock("@/plugins/store", () => ({ store: {} }));
vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-i18n")>()),
  useI18n: () => ({ t: (key: string) => key }),
}));

enableAutoUnmount(afterEach);

const NOTICE = '[data-testid="genre-tags-as-is"]';

const mountView = async (genreTagsAsIs: boolean) => {
  apiMock.getCoreConfigValue.mockResolvedValue(genreTagsAsIs);
  const wrapper = shallowMount(GenreManagement, {
    global: {
      mocks: { $t: (key: string) => key },
      renderStubDefaultSlot: true,
    },
  });
  await flushPromises();
  return wrapper;
};

describe("GenreManagement", () => {
  beforeEach(() => {
    hasScopeMock.mockReturnValue(true);
  });

  it("heads the page with the header of the genre management", async () => {
    const wrapper = await mountView(false);

    expect(wrapper.getComponent(SettingsPageHeader).props("page")).toBe(
      "genres",
    );
  });

  it("offers both restores and no notice while genre tags get folded into the catalog", async () => {
    const wrapper = await mountView(false);

    expect(apiMock.getCoreConfigValue).toHaveBeenCalledWith(
      "music",
      "use_genre_tags_as_is",
    );
    expect(wrapper.find(NOTICE).exists()).toBe(false);
    expect(
      wrapper
        .findAllComponents(GenreRestorePanel)
        .map((panel) => panel.props("buttonText")),
    ).toEqual([
      "settings.restore_missing_defaults",
      "settings.full_restore_genres",
    ]);
  });

  it("hides restoring missing defaults and shows the notice while genre tags are used as they are", async () => {
    const wrapper = await mountView(true);

    expect(wrapper.find(NOTICE).exists()).toBe(true);
    expect(
      wrapper
        .findAllComponents(GenreRestorePanel)
        .map((panel) => panel.props("buttonText")),
    ).toEqual(["settings.full_restore_genres"]);
  });
});

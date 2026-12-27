import SettingsPageHeader from "@/components/settings/SettingsPageHeader.vue";
import { CardContent } from "@/components/ui/card";
import About from "@/views/settings/About.vue";
import {
  Braces,
  Bug,
  ExternalLink,
  FileText,
  Library,
  Lightbulb,
  MessagesSquare,
  ScrollText,
} from "@lucide/vue";
import {
  enableAutoUnmount,
  flushPromises,
  shallowMount,
} from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";

const { apiMock } = vi.hoisted(() => ({
  apiMock: {
    serverInfo: { value: undefined },
    getLibraryArtistsCount: vi.fn(async () => 0),
    getLibraryAlbumsCount: vi.fn(async () => 0),
    getLibraryTracksCount: vi.fn(async () => 0),
    getLibraryPlaylistsCount: vi.fn(async () => 0),
    getLibraryRadiosCount: vi.fn(async () => 0),
  },
}));

vi.mock("@/plugins/api", () => ({ api: apiMock, default: apiMock }));
vi.mock("@/plugins/auth", () => ({ authManager: { hasScope: () => true } }));
vi.mock("@/plugins/store", () => ({ store: {} }));
vi.mock("@/composables/useServerTime", () => ({
  useServerTime: () => ({ offsetSeconds: ref(null) }),
}));
vi.mock("vue-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-router")>()),
  useRouter: () => ({ push: vi.fn() }),
}));

enableAutoUnmount(afterEach);

describe("About", () => {
  it("heads the page with the header of About", async () => {
    const wrapper = shallowMount(About, {
      global: { mocks: { $t: (key: string) => key } },
    });
    await flushPromises();

    expect(wrapper.getComponent(SettingsPageHeader).props("page")).toBe(
      "about",
    );
  });

  // global.css turns selection off on every element, so the card alone is not enough
  it("lets the server details be selected and copied", async () => {
    const wrapper = shallowMount(About, {
      global: {
        mocks: { $t: (key: string) => key },
        renderStubDefaultSlot: true,
      },
    });
    await flushPromises();

    const details = wrapper
      .findAllComponents(CardContent)
      .find((card) => card.text().includes("settings.server_version"));
    expect(details?.classes()).toEqual(
      expect.arrayContaining(["select-text", "[&_*]:select-text"]),
    );
  });

  it("uses lucide icons for the settings links", async () => {
    const wrapper = shallowMount(About, {
      global: {
        mocks: { $t: (key: string) => key },
        renderStubDefaultSlot: true,
      },
    });
    await flushPromises();

    expect(wrapper.findAllComponents(ExternalLink)).toHaveLength(7);
    for (const icon of [
      FileText,
      Library,
      Braces,
      Lightbulb,
      Bug,
      MessagesSquare,
      ScrollText,
    ]) {
      expect(wrapper.findComponent(icon).exists()).toBe(true);
    }
    expect(wrapper.find("v-icon").exists()).toBe(false);
  });

  it("shows each count independently while others are pending or failed", async () => {
    const artistsCount = Promise.withResolvers<number>();
    apiMock.getLibraryArtistsCount.mockReturnValueOnce(artistsCount.promise);
    apiMock.getLibraryAlbumsCount.mockRejectedValueOnce(new Error("offline"));
    apiMock.getLibraryRadiosCount.mockResolvedValueOnce(42);
    const wrapper = shallowMount(About, {
      global: {
        mocks: { $t: (key: string) => key },
        renderStubDefaultSlot: true,
      },
    });
    await flushPromises();

    const count = (key: string) =>
      wrapper
        .findAll("item-stub")
        .find((item) => item.text().includes(`settings.${key}_in_library`))!
        .find("span")
        .text();
    expect(count("artists")).toBe("—");
    expect(count("albums")).toBe("—");
    expect(count("radio")).toBe("42");

    artistsCount.resolve(0);
    await flushPromises();
    expect(count("artists")).toBe("0");
  });
});

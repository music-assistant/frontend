import type { ToolBarMenuItem } from "@/components/Toolbar.vue";
import {
  type ProviderManifest,
  ProviderStage,
  Scope,
} from "@/plugins/api/interfaces";
import LibraryPodcasts from "@/views/LibraryPodcasts.vue";
import { shallowMount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { providerManifest } from "../fixtures/providerManifest";
import {
  BUILTIN_ROLE_SCOPES,
  MEMBER_WITHOUT_OWN_SCOPES,
  scopeChecker,
} from "../fixtures/scopes";

const { apiMock, hasScope, startAddProvider } = vi.hoisted(() => ({
  apiMock: {
    providerManifests: {} as Record<string, ProviderManifest>,
    subscribe: vi.fn(() => () => {}),
  },
  hasScope: vi.fn<(scope: Scope) => boolean>(),
  startAddProvider: vi.fn(),
}));

vi.mock("@/plugins/api", () => ({ default: apiMock, api: apiMock }));
vi.mock("@/plugins/auth", () => ({ authManager: { hasScope } }));
vi.mock("@/helpers/provider_add", () => ({ startAddProvider }));
// the page as it hands its menu items to the listing
vi.mock("@/components/ItemsListing.vue", () => ({
  default: {
    name: "ItemsListing",
    props: ["extraMenuItems"],
    template: "<div />",
  },
}));
vi.mock("@/composables/useLibrarySync", () => ({
  onLibrarySyncCompleted: () => () => {},
}));

const podcastFeed = providerManifest({
  domain: "podcastfeed",
  multi_instance: true,
  has_setup_flow: true,
});

const menuItems = (): ToolBarMenuItem[] =>
  shallowMount(LibraryPodcasts, {
    global: { mocks: { $t: (key: string) => key } },
  })
    .findComponent({ name: "ItemsListing" })
    .props("extraMenuItems");

describe("LibraryPodcasts", () => {
  beforeEach(() => {
    apiMock.providerManifests = { podcastfeed: podcastFeed };
    hasScope.mockImplementation(scopeChecker(BUILTIN_ROLE_SCOPES.user));
    startAddProvider.mockClear();
  });

  it("offers a member to add a podcast by its url, which sets up a podcast feed", () => {
    const items = menuItems();
    expect(items.map((item) => item.label)).toEqual(["add_podcast_url"]);

    items[0].action?.();
    expect(startAddProvider).toHaveBeenCalledWith(podcastFeed);
  });

  it("does not offer it to a member who may not add music sources", () => {
    hasScope.mockImplementation(scopeChecker(MEMBER_WITHOUT_OWN_SCOPES));
    expect(menuItems()).toEqual([]);
  });

  it("does not offer it when the podcast feed provider cannot be set up", () => {
    apiMock.providerManifests = {};
    expect(menuItems()).toEqual([]);

    apiMock.providerManifests = {
      podcastfeed: { ...podcastFeed, stage: ProviderStage.DEPRECATED },
    };
    expect(menuItems()).toEqual([]);
  });
});

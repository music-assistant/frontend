import type { ToolBarMenuItem } from "@/components/Toolbar.vue";
import {
  ProviderFeature,
  type ProviderInstance,
  type Scope,
  type User,
} from "@/plugins/api/interfaces";
import LibraryPlaylists from "@/views/LibraryPlaylists.vue";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { providerInstance } from "../fixtures/providerInstance";
import { BUILTIN_ROLE_SCOPES, scopeChecker } from "../fixtures/scopes";
import { user } from "../fixtures/user";

const { apiMock, authMock, storeMock } = vi.hoisted(() => ({
  apiMock: {
    providers: {} as Record<string, ProviderInstance>,
    subscribe: vi.fn(() => () => {}),
    subscribe_multi: vi.fn(() => () => {}),
  },
  authMock: { hasScope: vi.fn<(scope: Scope) => boolean>() },
  storeMock: {
    currentUser: undefined as User | undefined,
    enabledPlugins: new Set<string>(),
  },
}));

vi.mock("@/plugins/api", () => ({ api: apiMock, default: apiMock }));
vi.mock("@/plugins/auth", () => ({ authManager: authMock }));
vi.mock("@/plugins/store", () => ({ store: storeMock }));
vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));
vi.mock("@/composables/useLibrarySync", () => ({
  onLibrarySyncCompleted: () => () => {},
}));
vi.mock("@/components/ItemsListing.vue", () => ({
  default: {
    name: "ItemsListing",
    props: ["extraMenuItems"],
    template: "<div />",
  },
}));
vi.mock("@/components/LibraryEmptyState.vue", () => ({
  default: { name: "LibraryEmptyState", template: "<div />" },
}));

enableAutoUnmount(afterEach);

describe("LibraryPlaylists create menu", () => {
  it("only offers sources the user may write to, also as an administrator", async () => {
    authMock.hasScope.mockImplementation(
      scopeChecker(BUILTIN_ROLE_SCOPES.admin),
    );
    storeMock.currentUser = user({ user_id: "me" });
    const owners = { Household: null, Mine: "me", Theirs: "other" };
    apiMock.providers = Object.fromEntries(
      Object.entries(owners).map(([name, owner]) => [
        name,
        providerInstance({
          name,
          instance_id: name,
          owner,
          supported_features: [ProviderFeature.PLAYLIST_CREATE],
        }),
      ]),
    );

    const wrapper = mount(LibraryPlaylists, {
      global: { mocks: { $t: (key: string) => key } },
    });
    await wrapper.vm.$nextTick();

    const menu: ToolBarMenuItem[] = wrapper
      .findComponent({ name: "ItemsListing" })
      .props("extraMenuItems");
    const create = menu.find((item) => item.label === "create_playlist_on");
    expect(create?.subItems?.map((item) => item.labelArgs)).toEqual([
      ["Household"],
      ["Mine"],
    ]);
  });
});

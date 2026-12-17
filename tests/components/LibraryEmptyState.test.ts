import LibraryEmptyState from "@/components/LibraryEmptyState.vue";
import { MENU_PREFERENCE_KEY } from "@/components/navigation/utils/getMenuItems";
import {
  type BackgroundTask,
  MediaType,
  ProviderFeature,
  type ProviderInstance,
  type ProviderManifest,
  ProviderOffering,
} from "@/plugins/api/interfaces";
import {
  eventbus,
  type DeleteConfirmationDialogEvent,
} from "@/plugins/eventbus";
import { mount, RouterLinkStub } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { providerInstance } from "../fixtures/providerInstance";
import { providerManifest } from "../fixtures/providerManifest";
import { BUILTIN_ROLE_SCOPES, scopeChecker } from "../fixtures/scopes";

const {
  apiMock,
  storeMock,
  syncTasks,
  hasScope,
  setUserPreference,
  openCommandCenter,
  routerPush,
  toastSuccess,
  toastError,
} = vi.hoisted(() => ({
  apiMock: {
    players: {},
    providers: {} as Record<string, ProviderInstance>,
    providerManifests: {} as Record<string, ProviderManifest>,
  },
  storeMock: {
    currentUser: { preferences: {} as Record<string, unknown> },
    enabledPlugins: new Set<string>(),
    hasLiveSources: false,
  },
  syncTasks: { value: [] as BackgroundTask[] },
  hasScope: vi.fn(),
  setUserPreference: vi.fn(),
  openCommandCenter: vi.fn(),
  routerPush: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("@/plugins/api", () => ({ api: apiMock, default: apiMock }));
vi.mock("@/plugins/store", () => ({ store: storeMock }));
vi.mock("@/plugins/auth", () => ({ authManager: { hasScope } }));
vi.mock("@/plugins/i18n", () => ({
  $t: (key: string) => key,
  canonicalizeLocale: (locale: string) => locale,
}));
vi.mock("@/composables/userPreferences", () => ({ setUserPreference }));
vi.mock("@/composables/background-tasks/useBackgroundTasks", () => ({
  useBackgroundTasks: () => ({ activeSyncTasks: syncTasks }),
}));
vi.mock("@/composables/useCommandCenter", () => ({
  useCommandCenter: () => ({ open: openCommandCenter }),
}));
vi.mock("vue-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-router")>()),
  useRouter: () => ({ push: routerPush }),
}));
vi.mock("vue-sonner", () => ({
  toast: { success: toastSuccess, error: toastError },
}));

// a translation as its key, followed by what it is filled in with
const translate = (key: string, args: unknown[] = []) =>
  [key, ...args].join(" ");

vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-i18n")>()),
  useI18n: () => ({ t: translate, locale: { value: "en" } }),
}));

function addSource(
  domain: string,
  provides: ProviderOffering[],
  overrides: Partial<ProviderInstance> = {},
) {
  const provider = providerInstance({
    domain,
    name: domain,
    is_streaming_provider: true,
    supported_features: [ProviderFeature.BROWSE],
    ...overrides,
  });
  apiMock.providers[provider.instance_id] = provider;
  apiMock.providerManifests[domain] = providerManifest({
    domain,
    name: domain,
    provides,
  });
}

function mountEmptyState(
  props: Partial<InstanceType<typeof LibraryEmptyState>["$props"]> = {},
) {
  return mount(LibraryEmptyState, {
    props: { mediaType: MediaType.RADIO, ...props },
    global: {
      mocks: { $t: translate },
      stubs: { RouterLink: RouterLinkStub },
    },
  });
}

const linkRoutes = (wrapper: ReturnType<typeof mountEmptyState>) =>
  wrapper.findAllComponents(RouterLinkStub).map((link) => link.props("to"));

const button = (wrapper: ReturnType<typeof mountEmptyState>, text: string) =>
  wrapper.findAll("button").find((item) => item.text() === text);

describe("LibraryEmptyState", () => {
  let confirmations: DeleteConfirmationDialogEvent[];
  const onConfirmation = (event: DeleteConfirmationDialogEvent) =>
    confirmations.push(event);

  beforeEach(() => {
    vi.clearAllMocks();
    apiMock.providers = {};
    apiMock.providerManifests = {};
    storeMock.currentUser = { preferences: {} };
    syncTasks.value = [];
    hasScope.mockImplementation(scopeChecker(BUILTIN_ROLE_SCOPES.admin));
    setUserPreference.mockResolvedValue(true);
    confirmations = [];
    eventbus.on("deleteConfirmationDialog", onConfirmation);
  });

  afterEach(() => {
    eventbus.off("deleteConfirmationDialog", onConfirmation);
  });

  it("sends who may add a source to the Marketplace when none offers the media type", () => {
    addSource("spotify", [ProviderOffering.TRACK]);

    const wrapper = mountEmptyState();

    expect(wrapper.text()).toContain("library_empty.no_source radios");
    expect(linkRoutes(wrapper)).toEqual([
      { name: "catalog", query: { types: "music", label: "radio" } },
    ]);
    expect(button(wrapper, "search")).toBeUndefined();
  });

  it("opens the Marketplace on the library sources for a page of music", () => {
    const wrapper = mountEmptyState({ mediaType: MediaType.TRACK });

    expect(linkRoutes(wrapper)).toEqual([
      { name: "catalog", query: { types: "music", label: "library" } },
    ]);
  });

  it("tells who may not add a source to ask for one", () => {
    hasScope.mockImplementation(scopeChecker(BUILTIN_ROLE_SCOPES.guest));

    const wrapper = mountEmptyState();

    expect(wrapper.text()).toContain("library_empty.no_source_member radios");
    expect(linkRoutes(wrapper)).toEqual([]);
  });

  it("offers to browse and search the sources that have the media type", async () => {
    addSource("bbc_sounds", [ProviderOffering.RADIO]);
    addSource("spotify", [ProviderOffering.TRACK]);

    const wrapper = mountEmptyState();

    expect(wrapper.text()).toContain("library_empty.has_source");
    expect(wrapper.text()).toContain("library_empty.browse_source bbc_sounds");
    expect(linkRoutes(wrapper)).toEqual([
      { name: "browse", query: { path: "bbc_sounds--1://" } },
    ]);

    await button(wrapper, "search")!.trigger("click");

    expect(openCommandCenter).toHaveBeenCalledWith({
      mediaTypes: [MediaType.RADIO],
    });
  });

  it("only tells that the library is syncing while a source fills the page", () => {
    addSource("bbc_sounds", [ProviderOffering.RADIO]);
    addSource("radiobrowser", [ProviderOffering.RADIO]);
    syncTasks.value = ["bbc_sounds--1", "radiobrowser--1"].map(
      (instanceId) =>
        ({
          metadata: {
            provider_instance: instanceId,
            media_type: MediaType.RADIO,
          },
        }) as unknown as BackgroundTask,
    );

    const wrapper = mountEmptyState({
      actions: [{ label: "add_url_item", action: vi.fn() }],
    });

    expect(wrapper.text()).toContain("library_empty.syncing_title");
    expect(wrapper.text()).toContain(
      "library_empty.syncing bbc_sounds and radiobrowser",
    );
    expect(linkRoutes(wrapper)).toEqual([]);
    expect(wrapper.findAll("button")).toEqual([]);
  });

  it("shows the page's own ways to add an item as buttons", async () => {
    const action = vi.fn();

    const wrapper = mountEmptyState({
      actions: [{ label: "add_url_item", action }],
    });
    await button(wrapper, "add_url_item")!.trigger("click");

    expect(action).toHaveBeenCalledOnce();
  });

  it("hides the page from the menu once that is confirmed", async () => {
    const wrapper = mountEmptyState();

    await button(wrapper, "library_empty.hide_from_menu")!.trigger("click");

    expect(confirmations).toHaveLength(1);
    expect(confirmations[0]).toMatchObject({
      title: "library_empty.hide_title radios",
      destructive: false,
    });
    expect(setUserPreference).not.toHaveBeenCalled();

    await confirmations[0].onConfirm();

    expect(setUserPreference).toHaveBeenCalledWith(
      MENU_PREFERENCE_KEY,
      expect.objectContaining({ hidden: ["radios"] }),
      { suppressGlobalError: true },
    );
    expect(toastSuccess).toHaveBeenCalledWith(
      "library_empty.hide_success radios",
    );
    expect(routerPush).toHaveBeenCalledWith({ name: "discover" });
  });

  it("says so and stays on the page when hiding it could not be saved", async () => {
    setUserPreference.mockResolvedValue(false);
    const wrapper = mountEmptyState();

    await button(wrapper, "library_empty.hide_from_menu")!.trigger("click");
    await confirmations[0].onConfirm();

    expect(toastError).toHaveBeenCalledWith("library_empty.hide_failed radios");
    expect(toastSuccess).not.toHaveBeenCalled();
    expect(routerPush).not.toHaveBeenCalled();
  });

  it("does not offer to hide a page that is hidden already", () => {
    storeMock.currentUser = {
      preferences: { [MENU_PREFERENCE_KEY]: { hidden: ["radios"] } },
    };

    const wrapper = mountEmptyState();

    expect(button(wrapper, "library_empty.hide_from_menu")).toBeUndefined();
  });
});

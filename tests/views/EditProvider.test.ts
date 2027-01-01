import ProviderSaveErrorDialog from "@/components/ProviderSaveErrorDialog.vue";
import PlayerStatusBanner from "@/components/settings/players/PlayerStatusBanner.vue";
import ProviderMaintainerMarker from "@/components/settings/providers/ProviderMaintainerMarker.vue";
import type { ContextMenuItem } from "@/helpers/context_menu_item";
import {
  config,
  enableAutoUnmount,
  flushPromises,
  shallowMount,
  type VueWrapper,
} from "@vue/test-utils";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { defineComponent, h, type Ref } from "vue";
import { provideEditedProviderName } from "@/composables/useEditedProviderName";
import {
  type ConfigEntry,
  ConfigEntryType,
  EventType,
  ProviderFeature,
  ProviderSharing,
  ProviderStatus,
  ProviderTier,
  ProviderType,
  type ProviderConfig,
  type Scope,
  SharedPlayback,
} from "@/plugins/api/interfaces";
import type { MusicAssistantApi } from "@/plugins/api";
import { ApiCommandError } from "@/plugins/api/errors";
import { store } from "@/plugins/store";
import globalCss from "@/styles/global.css?inline";
import EditProvider from "@/views/settings/EditProvider.vue";
import { providerConfig } from "../fixtures/providerConfig";
import { BUILTIN_ROLE_SCOPES, scopeChecker } from "../fixtures/scopes";
import { user } from "../fixtures/user";

const {
  apiMock,
  authMock,
  eventbusMock,
  i18nMock,
  openLinkInNewTabMock,
  routerMock,
  toastMock,
  unsubscribeMock,
} = vi.hoisted(() => ({
  apiMock: {
    getAllUsers: vi.fn<MusicAssistantApi["getAllUsers"]>(),
    getProvider: vi.fn<MusicAssistantApi["getProvider"]>(),
    getProviderConfig: vi.fn<MusicAssistantApi["getProviderConfig"]>(),
    getShareCandidates: vi.fn<MusicAssistantApi["getShareCandidates"]>(),
    invokeProviderConfigAction:
      vi.fn<MusicAssistantApi["invokeProviderConfigAction"]>(),
    providerManifests: {
      sendspin: {
        allow_disable: false,
        builtin: true,
        codeowners: [] as string[],
        credits: [],
        description: "Sendspin player provider",
        documentation: "",
        domain: "sendspin",
        has_setup_flow: false,
        name: "Sendspin",
        self_service: true,
        support_url: null as string | null,
        tier: "core" as ProviderTier,
      },
      spotify: {
        allow_disable: true,
        builtin: false,
        codeowners: [] as string[],
        credits: [],
        description: "Spotify music provider",
        documentation: "https://example.com/spotify",
        domain: "spotify",
        has_setup_flow: true,
        name: "Spotify",
        self_service: true,
        support_url: null as string | null,
        tier: "core" as ProviderTier,
      },
    },
    providers: {},
    reloadProvider: vi.fn<MusicAssistantApi["reloadProvider"]>(),
    removeProviderConfig: vi.fn<MusicAssistantApi["removeProviderConfig"]>(),
    saveProviderConfig: vi.fn<MusicAssistantApi["saveProviderConfig"]>(),
    subscribe: vi.fn(),
  },
  authMock: {
    hasScope: vi.fn<(scope: Scope) => boolean>(),
  },
  eventbusMock: {
    emit: vi.fn(),
  },
  // a spy that returns the key, so the interpolation arguments a message is
  // given stay assertable
  i18nMock: {
    t: vi.fn((key: string) => key),
  },
  openLinkInNewTabMock: vi.fn<(url: string) => void>(),
  routerMock: {
    back: vi.fn(),
    push: vi.fn(),
    replace: vi.fn(),
    // the entry before the page, null on a page opened directly
    options: { history: { state: { back: null as string | null } } },
  },
  toastMock: {
    error: vi.fn(),
    success: vi.fn(),
  },
  unsubscribeMock: vi.fn(),
}));

let providersUpdated: (() => void) | undefined;

const SlotStub = {
  template: "<div><slot /></div>",
};

const providerDetailsStubs = {
  Badge: SlotStub,
  Card: SlotStub,
  CardContent: SlotStub,
  CardDescription: SlotStub,
  CardHeader: SlotStub,
};

// the rename dialog's shell, rendered where it is declared so the dialog can
// be driven through the template; kept out of the shared stubs because a real
// <button> would shadow the `button-stub` the other tests click
const renameDialogStubs = {
  Button: {
    props: ["disabled", "loading"],
    template: '<button :disabled="disabled || loading"><slot /></button>',
  },
  Dialog: {
    props: ["open"],
    template: '<div v-if="open"><slot /></div>',
  },
  DialogContent: SlotStub,
  DialogFooter: SlotStub,
  DialogHeader: SlotStub,
  DialogTitle: SlotStub,
  Input: {
    props: ["modelValue"],
    emits: ["update:modelValue"],
    template:
      '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
  },
};

vi.mock("@/plugins/api", () => ({
  api: apiMock,
  default: apiMock,
}));

vi.mock("@/plugins/auth", () => ({
  authManager: authMock,
}));

vi.mock("@/plugins/eventbus", () => ({
  eventbus: eventbusMock,
}));

vi.mock("@/helpers/utils", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/helpers/utils")>();
  return {
    getExternalLinkUrl: (url?: string) =>
      url?.startsWith("http://") || url?.startsWith("https://")
        ? url
        : undefined,
    // the real renderer, so the error banner's markdown is assertable
    markdownToHtml: actual.markdownToHtml,
    providerMarkdownToHtml: actual.providerMarkdownToHtml,
    openActionUrlEntries: <T>(entries: T) => entries,
    openLinkInNewTab: openLinkInNewTabMock,
  };
});

vi.mock("@/plugins/i18n", () => ({
  $t: i18nMock.t,
}));

vi.mock("vue-sonner", () => ({
  toast: toastMock,
}));

vi.mock("vue-i18n", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-i18n")>();
  return {
    ...actual,
    useI18n: () => i18nMock,
  };
});

vi.mock("@/plugins/router", () => ({
  default: routerMock,
}));

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>();
  return {
    ...actual,
    useRouter: () => routerMock,
  };
});

// the parts the page is split into render with it; what they use stays stubbed
const originalStubs = config.global.stubs;
config.global.stubs = {
  ...originalStubs,
  ProviderErrorBanner: false,
  ProviderRenameDialog: false,
  ProviderSettingsHeader: false,
};

afterAll(() => {
  config.global.stubs = originalStubs;
});

beforeEach(() => {
  vi.clearAllMocks();
  routerMock.options.history.state.back = null;
  providersUpdated = undefined;
  authMock.hasScope.mockImplementation(scopeChecker(BUILTIN_ROLE_SCOPES.admin));
  store.currentUser = undefined;
  apiMock.providerManifests.spotify.allow_disable = true;
  apiMock.providerManifests.spotify.codeowners = [];
  apiMock.providerManifests.spotify.documentation =
    "https://example.com/spotify";
  apiMock.providerManifests.spotify.has_setup_flow = true;
  apiMock.providerManifests.spotify.self_service = true;
  apiMock.providerManifests.spotify.support_url = null;
  apiMock.providerManifests.spotify.tier = ProviderTier.CORE;
  apiMock.getAllUsers.mockResolvedValue([]);
  apiMock.getProvider.mockReturnValue(undefined);
  apiMock.getShareCandidates.mockResolvedValue([]);
  apiMock.subscribe.mockImplementation(
    (event: EventType, callback: () => void) => {
      if (event === EventType.PROVIDERS_UPDATED) {
        providersUpdated = callback;
      }
      return unsubscribeMock;
    },
  );
});

// the api mock is a module singleton and the real form guards the window, so a
// page left mounted reaches into the next test
enableAutoUnmount(afterEach);

describe("EditProvider", () => {
  it("shows provider status and direct support actions", async () => {
    apiMock.getProviderConfig.mockResolvedValue(
      spotifyConfig(ProviderStatus.LOADED),
    );

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "spotify--test",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
        stubs: providerDetailsStubs,
      },
    });
    await flushPromises();

    expect(wrapper.get('[data-testid="provider-status"]').text()).toContain(
      "settings.provider_status_loaded",
    );
    expect(wrapper.get("h2").text()).toBe("Spotify");
    expect(wrapper.find('[data-testid="provider-reconfigure"]').exists()).toBe(
      true,
    );
    expect(
      wrapper.get('[data-testid="provider-documentation"]').attributes(),
    ).toMatchObject({
      href: "https://example.com/spotify",
      rel: "noopener noreferrer",
      target: "_blank",
    });
    expect(
      wrapper.get('[data-testid="provider-known-issues"]').attributes(),
    ).toMatchObject({
      href: "https://github.com/music-assistant/support/issues?q=is%3Aissue%20state%3Aopen%20label%3A%22spotify%22",
      rel: "noopener noreferrer",
      target: "_blank",
    });
    expect(
      wrapper.get('[data-testid="provider-get-help"]').attributes(),
    ).toMatchObject({
      href: "https://github.com/music-assistant/support/issues/new?template=1_bug_report.yml&labels=triage%2Cspotify&title=Spotify%3A+",
      rel: "noopener noreferrer",
      target: "_blank",
    });
    expect(wrapper.findComponent(ProviderMaintainerMarker).exists()).toBe(
      false,
    );
  });

  it("marks a community provider, names its maintainers and links to their support only", async () => {
    apiMock.providerManifests.spotify.tier = ProviderTier.COMMUNITY;
    apiMock.providerManifests.spotify.codeowners = [
      "@jane",
      "@music-assistant",
    ];
    apiMock.providerManifests.spotify.support_url =
      "https://github.com/jane/spotify/issues";
    apiMock.getProviderConfig.mockResolvedValue(
      spotifyConfig(ProviderStatus.LOADED),
    );

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "spotify--test",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
        stubs: providerDetailsStubs,
      },
    });
    await flushPromises();

    expect(
      wrapper.getComponent(ProviderMaintainerMarker).props("variant"),
    ).toBe("icon");
    const codeowners = wrapper.get('[data-testid="provider-codeowners"]');
    expect(codeowners.html()).toContain("https://github.com/jane");
    expect(codeowners.html()).not.toContain("music-assistant");
    expect(
      wrapper.get('[data-testid="provider-get-help"]').attributes("href"),
    ).toBe("https://github.com/jane/spotify/issues");
    expect(wrapper.find('[data-testid="provider-known-issues"]').exists()).toBe(
      false,
    );
  });

  it("names the maintainers of a core provider without marking it community", async () => {
    apiMock.providerManifests.spotify.codeowners = [
      "@music-assistant",
      "@jane",
    ];
    apiMock.getProviderConfig.mockResolvedValue(
      spotifyConfig(ProviderStatus.LOADED),
    );

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "spotify--test",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
        stubs: providerDetailsStubs,
      },
    });
    await flushPromises();

    expect(wrapper.findComponent(ProviderMaintainerMarker).exists()).toBe(
      false,
    );
    const codeowners = wrapper.get('[data-testid="provider-codeowners"]');
    expect(codeowners.html()).toContain("https://github.com/jane");
    expect(codeowners.html()).not.toContain("music-assistant");
  });

  it("names no maintainers for a provider only the project owns", async () => {
    apiMock.providerManifests.spotify.codeowners = ["@music-assistant"];
    apiMock.getProviderConfig.mockResolvedValue(
      spotifyConfig(ProviderStatus.LOADED),
    );

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "spotify--test",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
        stubs: providerDetailsStubs,
      },
    });
    await flushPromises();

    expect(wrapper.find('[data-testid="provider-codeowners"]').exists()).toBe(
      false,
    );
  });

  it("shows the custom name of a source that is not loaded, and hands the settings frame the same one", async () => {
    // not in api.providers: nothing is running to ask for a name, so only the
    // configuration knows this instance is not just "Spotify"
    const config = spotifyConfig(
      ProviderStatus.DISABLED,
      "current value",
      undefined,
      false,
    );
    config.name = "The kitchen's Spotify";
    apiMock.getProviderConfig.mockResolvedValue(config);

    const { wrapper, publishedName } = mountFramedProvider();
    await flushPromises();

    expect(wrapper.get("h2").text()).toBe("The kitchen's Spotify");
    expect(publishedName.value).toBe("The kitchen's Spotify");

    wrapper.unmount();

    // opening another provider next should fall back to that one's own name
    expect(publishedName.value).toBe("");
  });

  it("routes to the calibration page from the Sendspin provider", async () => {
    apiMock.getProviderConfig.mockResolvedValue(sendspinConfig());

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "sendspin",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
        stubs: providerDetailsStubs,
      },
    });
    await flushPromises();

    const calibrate = wrapper.get(
      '[data-testid="provider-sendspin-sync-calibrate"]',
    );
    // In-app navigation: a router push, never an anchor opening a new tab.
    expect(calibrate.attributes("href")).toBeUndefined();
    expect(calibrate.attributes("target")).toBeUndefined();

    await calibrate.trigger("click");

    expect(routerMock.push).toHaveBeenCalledWith({ name: "sendspin-sync" });
  });

  it("hides the calibration link from a non-admin", async () => {
    // Calibration takes the speakers over and writes their delays, which the
    // server refuses below admin scope — so the route guard turns a non-admin
    // away and this link must not lead them there.
    authMock.hasScope.mockImplementation(
      scopeChecker(BUILTIN_ROLE_SCOPES.user),
    );
    apiMock.getProviderConfig.mockResolvedValue(sendspinConfig());

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "sendspin",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
        stubs: providerDetailsStubs,
      },
    });
    await flushPromises();

    expect(
      wrapper.find('[data-testid="provider-sendspin-sync-calibrate"]').exists(),
    ).toBe(false);
  });

  it("leaves other providers without a calibration link", async () => {
    apiMock.getProviderConfig.mockResolvedValue(
      spotifyConfig(ProviderStatus.LOADED),
    );

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "spotify--test",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
        stubs: providerDetailsStubs,
      },
    });
    await flushPromises();

    expect(
      wrapper.find('[data-testid="provider-sendspin-sync-calibrate"]').exists(),
    ).toBe(false);
    expect(
      wrapper.find('[data-testid="provider-documentation"]').exists(),
    ).toBe(true);
    expect(wrapper.find('[data-testid="provider-known-issues"]').exists()).toBe(
      true,
    );
  });

  it("hides reconfiguration when the provider has no setup flow", async () => {
    apiMock.providerManifests.spotify.has_setup_flow = false;
    apiMock.getProviderConfig.mockResolvedValue(
      spotifyConfig(ProviderStatus.LOADED),
    );

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "spotify--test",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
        stubs: providerDetailsStubs,
      },
    });
    await flushPromises();

    expect(wrapper.find('[data-testid="provider-reconfigure"]').exists()).toBe(
      false,
    );
  });

  it("hides documentation links with an unsafe URL", async () => {
    apiMock.providerManifests.spotify.documentation = "javascript:alert(1)";
    apiMock.getProviderConfig.mockResolvedValue(
      spotifyConfig(ProviderStatus.LOADED),
    );

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "spotify--test",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
        stubs: providerDetailsStubs,
      },
    });
    await flushPromises();

    expect(
      wrapper.find('[data-testid="provider-documentation"]').exists(),
    ).toBe(false);
  });

  it("disables the provider from the header menu", async () => {
    apiMock.getProviderConfig.mockResolvedValue(
      spotifyConfig(ProviderStatus.LOADED),
    );
    apiMock.saveProviderConfig.mockResolvedValue(
      spotifyConfig(ProviderStatus.DISABLED, "current value", undefined, false),
    );

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "spotify--test",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
        stubs: providerDetailsStubs,
      },
    });
    await flushPromises();

    (await menuEntry(wrapper, "settings.disable")).action?.();
    await flushPromises();

    expect(apiMock.saveProviderConfig).toHaveBeenCalledWith(
      "spotify",
      { enabled: false },
      "spotify--test",
    );
    expect(wrapper.get('[data-testid="provider-status"]').text()).toContain(
      "settings.provider_status_disabled",
    );
    expect(
      wrapper.findComponent({ name: "EditConfig" }).props("disabled"),
    ).toBe(true);
    expect(toastMock.success).toHaveBeenCalledWith("settings.provider_saved");
  });

  it("keeps the provider enabled when disabling fails", async () => {
    apiMock.getProviderConfig.mockResolvedValue(
      spotifyConfig(ProviderStatus.LOADED),
    );
    apiMock.saveProviderConfig.mockRejectedValue(new Error("Save failed"));

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "spotify--test",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
        stubs: { ...providerDetailsStubs, EditConfig: false },
      },
    });
    await flushPromises();

    (await menuEntry(wrapper, "settings.disable")).action?.();
    await flushPromises();

    expect(
      wrapper.findComponent({ name: "EditConfig" }).props("disabled"),
    ).toBe(false);
    expect(apiMock.getProviderConfig).toHaveBeenCalledTimes(2);
    // the api toasts a refused save itself
    expect(toastMock.error).not.toHaveBeenCalled();
  });

  it("reconciles provider state when enabling fails after being saved", async () => {
    apiMock.getProviderConfig
      .mockResolvedValueOnce(
        spotifyConfig(
          ProviderStatus.DISABLED,
          "current value",
          undefined,
          false,
        ),
      )
      .mockResolvedValueOnce(spotifyConfig(ProviderStatus.ERROR));
    apiMock.saveProviderConfig.mockRejectedValue(new Error("Load failed"));

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "spotify--test",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
        stubs: { ...providerDetailsStubs, EditConfig: false },
      },
    });
    await flushPromises();

    (await menuEntry(wrapper, "settings.enable")).action?.();
    await flushPromises();

    expect(apiMock.getProviderConfig).toHaveBeenCalledTimes(2);
    expect(
      wrapper.findComponent({ name: "EditConfig" }).props("disabled"),
    ).toBe(false);
    expect(wrapper.get('[data-testid="provider-status"]').text()).toContain(
      "settings.provider_status_error",
    );
    expect(wrapper.find('[data-testid="provider-reconfigure"]').exists()).toBe(
      true,
    );
  });

  it("ignores a toggle response after navigating to another provider", async () => {
    let resolveSave: (config: ProviderConfig) => void = () => {};
    apiMock.getProviderConfig
      .mockResolvedValueOnce(spotifyConfig(ProviderStatus.LOADED))
      .mockResolvedValueOnce(
        spotifyConfig(
          ProviderStatus.LOADED,
          "other value",
          undefined,
          true,
          "spotify--other",
        ),
      );
    apiMock.saveProviderConfig.mockImplementation(
      () =>
        new Promise<ProviderConfig>((resolve) => {
          resolveSave = resolve;
        }),
    );

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "spotify--test",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
        stubs: providerDetailsStubs,
      },
    });
    await flushPromises();

    (await menuEntry(wrapper, "settings.disable")).action?.();
    await wrapper.setProps({ instanceId: "spotify--other" });
    await flushPromises();

    resolveSave(
      spotifyConfig(ProviderStatus.DISABLED, "current value", undefined, false),
    );
    await flushPromises();

    expect(
      wrapper.findComponent({ name: "EditConfig" }).props("disabled"),
    ).toBe(false);
    expect(wrapper.get('[data-testid="provider-status"]').text()).toContain(
      "settings.provider_status_loaded",
    );
  });

  it("ignores a toggle error after navigating to another provider", async () => {
    let rejectSave: (error: Error) => void = () => {};
    apiMock.getProviderConfig
      .mockResolvedValueOnce(spotifyConfig(ProviderStatus.LOADED))
      .mockResolvedValueOnce(
        spotifyConfig(
          ProviderStatus.LOADED,
          "other value",
          undefined,
          true,
          "spotify--other",
        ),
      );
    apiMock.saveProviderConfig.mockImplementation(
      () =>
        new Promise<ProviderConfig>((_resolve, reject) => {
          rejectSave = reject;
        }),
    );

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "spotify--test",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
        stubs: providerDetailsStubs,
      },
    });
    await flushPromises();

    (await menuEntry(wrapper, "settings.disable")).action?.();
    await wrapper.setProps({ instanceId: "spotify--other" });
    await flushPromises();

    rejectSave(new Error("Old provider failed"));
    await flushPromises();

    expect(apiMock.getProviderConfig).toHaveBeenCalledTimes(2);
    expect(toastMock.error).not.toHaveBeenCalled();
    expect(wrapper.get('[data-testid="provider-status"]').text()).toContain(
      "settings.provider_status_loaded",
    );
  });

  it("disables the disable item while enabled when disabling is not supported", async () => {
    apiMock.providerManifests.spotify.allow_disable = false;
    apiMock.getProviderConfig.mockResolvedValue(
      spotifyConfig(ProviderStatus.LOADED),
    );

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "spotify--test",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
        stubs: providerDetailsStubs,
      },
    });
    await flushPromises();

    expect((await menuEntry(wrapper, "settings.disable")).disabled).toBe(true);
    expect(
      (await menuEntry(wrapper, "settings.reset_to_defaults")).disabled,
    ).toBe(false);
  });

  it("resets the form to its defaults from the header menu", async () => {
    apiMock.getProviderConfig.mockResolvedValue(
      spotifyConfig(ProviderStatus.LOADED),
    );
    const resetToDefaults = vi.fn();

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "spotify--test",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
        stubs: {
          ...providerDetailsStubs,
          EditConfig: {
            name: "EditConfig",
            methods: { resetToDefaults },
            template: "<div />",
          },
        },
      },
    });
    await flushPromises();

    (await menuEntry(wrapper, "settings.reset_to_defaults")).action?.();

    expect(resetToDefaults).toHaveBeenCalled();
  });

  it("leaves the advanced toggle to the settings form", async () => {
    const config = spotifyConfig(ProviderStatus.LOADED);
    config.values.account.advanced = true;
    apiMock.getProviderConfig.mockResolvedValue(config);

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "spotify--test",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
        stubs: providerDetailsStubs,
      },
    });
    await flushPromises();

    expect(
      wrapper.findComponent({ name: "AdvancedSettingsToggle" }).exists(),
    ).toBe(false);
    expect(
      wrapper.findComponent({ name: "EditConfig" }).props("configEntries"),
    ).toContainEqual(expect.objectContaining({ key: "account" }));
  });

  it("enables a disabled provider when disabling is not supported", async () => {
    apiMock.providerManifests.spotify.allow_disable = false;
    apiMock.getProviderConfig.mockResolvedValue(
      spotifyConfig(ProviderStatus.DISABLED, "current value", undefined, false),
    );
    apiMock.saveProviderConfig.mockResolvedValue(
      spotifyConfig(ProviderStatus.LOADED),
    );

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "spotify--test",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
        stubs: providerDetailsStubs,
      },
    });
    await flushPromises();

    const enableEntry = await menuEntry(wrapper, "settings.enable");
    expect(enableEntry.disabled).toBe(false);
    enableEntry.action?.();
    await flushPromises();

    expect(apiMock.saveProviderConfig).toHaveBeenCalledWith(
      "spotify",
      { enabled: true },
      "spotify--test",
    );
    expect(
      wrapper.findComponent({ name: "EditConfig" }).props("disabled"),
    ).toBe(false);
  });

  it("refreshes provider state after a provider update", async () => {
    apiMock.getProviderConfig
      .mockResolvedValueOnce(
        spotifyConfig(ProviderStatus.AUTH_REQUIRED, "current value"),
      )
      .mockResolvedValueOnce(
        spotifyConfig(ProviderStatus.LOADED, "server refresh"),
      );

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "spotify--test",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
        stubs: { EditConfig: false },
      },
    });
    await flushPromises();
    expect(wrapper.text()).toContain("settings.provider_requires_attention");

    providersUpdated?.();
    await flushPromises();

    expect(apiMock.getProviderConfig).toHaveBeenCalledTimes(2);
    expect(wrapper.text()).not.toContain(
      "settings.provider_requires_attention",
    );
    expect(
      wrapper.findComponent({ name: "EditConfig" }).props("configEntries"),
    ).toEqual([
      expect.objectContaining({
        key: "account",
        value: "server refresh",
      }),
    ]);
    // what the server stores now is no change of the user's
    expect(
      wrapper
        .findComponent({ name: "SettingsSaveBar" })
        .props("unsavedChanges"),
    ).toBe(false);

    wrapper.unmount();
    expect(unsubscribeMock).toHaveBeenCalledOnce();
  });

  it("leaves out the settings the provider's own settings page shows", async () => {
    const config = spotifyConfig(ProviderStatus.LOADED);
    apiMock.getProviderConfig.mockResolvedValue({
      ...config,
      domain: "hass",
      values: {
        ...config.values,
        power_controls: {
          ...config.values.account,
          key: "power_controls",
          category: "player_controls",
        },
      },
    });

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "hass--test",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
      },
    });
    await flushPromises();

    expect(
      wrapper
        .findComponent({ name: "EditConfig" })
        .props("configEntries")
        .map(({ key, hidden }: ConfigEntry) => [key, hidden === true]),
    ).toEqual([
      ["account", false],
      ["power_controls", true],
    ]);
  });

  it("merges fresh entry definitions while keeping a pending local edit", async () => {
    apiMock.getProviderConfig
      .mockResolvedValueOnce(
        spotifyConfig(ProviderStatus.LOADED, "current value", []),
      )
      .mockResolvedValueOnce(
        spotifyConfig(ProviderStatus.LOADED, "server refresh", [
          { title: "Home Assistant", value: "ha" },
        ]),
      );

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "spotify--test",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
        stubs: { EditConfig: false },
      },
    });
    await flushPromises();

    // EditConfig edits the entry objects in place, so this is what a user
    // typing into the form leaves behind
    const editConfig = wrapper.findComponent({ name: "EditConfig" });
    editConfig.props("configEntries")[0].value = "typed but not saved";

    providersUpdated?.();
    await flushPromises();

    expect(apiMock.getProviderConfig).toHaveBeenCalledTimes(2);
    expect(editConfig.props("configEntries")).toEqual([
      expect.objectContaining({
        key: "account",
        value: "typed but not saved",
        options: [{ title: "Home Assistant", value: "ha" }],
      }),
    ]);
    expect(
      wrapper
        .findComponent({ name: "SettingsSaveBar" })
        .props("unsavedChanges"),
    ).toBe(true);
  });

  it("shows nothing unsaved once a source that failed to load comes back with all its settings", async () => {
    // a source that is not loaded has only the settings every source has
    const loaded = spotifyConfig(ProviderStatus.LOADED);
    loaded.values.quality = {
      ...loaded.values.account,
      key: "quality",
      value: "high",
    };
    apiMock.getProviderConfig
      .mockResolvedValueOnce(spotifyConfig(ProviderStatus.ERROR))
      .mockResolvedValueOnce(loaded);
    const wrapper = await mountProvider(undefined, { EditConfig: false });

    providersUpdated?.();
    await flushPromises();

    expect(
      wrapper.findComponent({ name: "EditConfig" }).props("configEntries"),
    ).toEqual([
      expect.objectContaining({ key: "account" }),
      expect.objectContaining({ key: "quality", value: "high" }),
    ]);
    expect(
      wrapper
        .findComponent({ name: "SettingsSaveBar" })
        .props("unsavedChanges"),
    ).toBe(false);
  });

  it("ignores a refresh that answers after a setting applied at once", async () => {
    const config = spotifyConfig(ProviderStatus.LOADED);
    config.values.quality = {
      ...config.values.account,
      key: "quality",
      immediate_apply: true,
      value: "high",
    };
    const stored = structuredClone(config);
    stored.values.quality.value = "low";
    const wrapper = await mountProvider(structuredClone(config), {
      EditConfig: false,
    });
    let answerRefresh!: (config: ProviderConfig) => void;
    apiMock.getProviderConfig.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          answerRefresh = resolve;
        }),
    );
    apiMock.saveProviderConfig.mockResolvedValueOnce(stored);
    providersUpdated?.();
    const editConfig = wrapper.findComponent({ name: "EditConfig" });

    editConfig.vm.$emit("immediateApply", { quality: "low" });
    await flushPromises();
    // read before the save landed
    answerRefresh(config);
    await flushPromises();

    expect(editConfig.props("configEntries")).toEqual([
      expect.objectContaining({ key: "account" }),
      expect.objectContaining({ key: "quality", value: "low" }),
    ]);
  });

  it("keeps the other edits when a setting applies at once", async () => {
    const config = spotifyConfig(ProviderStatus.LOADED);
    config.values.quality = {
      ...config.values.account,
      key: "quality",
      immediate_apply: true,
      value: "high",
    };
    const stored = structuredClone(config);
    stored.values.quality.value = "low";
    apiMock.saveProviderConfig.mockResolvedValueOnce(stored);
    const wrapper = await mountProvider(config, { EditConfig: false });
    const editConfig = wrapper.findComponent({ name: "EditConfig" });
    editConfig.props("configEntries")[0].value = "typed but not saved";

    editConfig.vm.$emit("immediateApply", { quality: "low" });
    await flushPromises();

    expect(editConfig.props("configEntries")).toEqual([
      expect.objectContaining({ key: "account", value: "typed but not saved" }),
      expect.objectContaining({ key: "quality", value: "low" }),
    ]);
  });

  it("keeps form values when an action returns entries without them", async () => {
    apiMock.getProviderConfig.mockResolvedValue(
      spotifyConfig(ProviderStatus.LOADED, "current value"),
    );
    // an action response carries entry definitions only, never the stored values
    apiMock.invokeProviderConfigAction.mockResolvedValue([
      {
        category: "generic",
        default_value: null,
        key: "account",
        label: "Account",
        options: [],
        required: false,
        type: ConfigEntryType.STRING,
      },
    ]);

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "spotify--test",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
      },
    });
    await flushPromises();

    const editConfig = wrapper.findComponent({ name: "EditConfig" });
    editConfig.vm.$emit("action", "verify", {}, false);
    await flushPromises();

    expect(editConfig.props("configEntries")).toEqual([
      expect.objectContaining({
        key: "account",
        value: "current value",
      }),
    ]);
  });

  it("starts with nothing unsaved on the page of another provider", async () => {
    apiMock.getProviderConfig
      .mockResolvedValueOnce(spotifyConfig(ProviderStatus.LOADED, "first"))
      .mockResolvedValueOnce(
        spotifyConfig(
          ProviderStatus.LOADED,
          "second",
          undefined,
          true,
          "spotify--other",
        ),
      );
    const wrapper = await mountProvider(undefined, { EditConfig: false });

    await wrapper.setProps({ instanceId: "spotify--other" });
    await flushPromises();

    const editConfig = wrapper.findComponent({ name: "EditConfig" });
    expect(editConfig.props("configEntries")).toEqual([
      expect.objectContaining({ key: "account", value: "second" }),
    ]);
    expect(
      wrapper
        .findComponent({ name: "SettingsSaveBar" })
        .props("unsavedChanges"),
    ).toBe(false);
  });

  it("keeps a value an action filled in unsaved", async () => {
    apiMock.getProviderConfig.mockResolvedValue(
      spotifyConfig(ProviderStatus.LOADED),
    );
    // an action such as signing in hands back the entries with the value it set
    apiMock.invokeProviderConfigAction.mockResolvedValue([
      {
        ...spotifyConfig(ProviderStatus.LOADED).values.account,
        value: "signed in",
      },
    ]);
    const wrapper = await mountProvider(undefined, { EditConfig: false });

    wrapper
      .findComponent({ name: "EditConfig" })
      .vm.$emit("action", "authenticate", {}, false);
    await flushPromises();

    expect(
      wrapper
        .findComponent({ name: "SettingsSaveBar" })
        .props("unsavedChanges"),
    ).toBe(true);
  });

  it("refreshes provider status when reconfiguration ends", async () => {
    apiMock.getProviderConfig
      .mockResolvedValueOnce(spotifyConfig(ProviderStatus.AUTH_REQUIRED))
      .mockResolvedValueOnce(spotifyConfig(ProviderStatus.LOADED));

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "spotify--test",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
        stubs: { EditConfig: false },
      },
    });
    await flushPromises();

    await wrapper.get("button-stub").trigger("click");

    const setupFlowCall = eventbusMock.emit.mock.calls.find(
      ([event]) => event === "setupFlowDialog",
    );
    setupFlowCall?.[1].onFlowEnded(true);
    await flushPromises();

    expect(apiMock.getProviderConfig).toHaveBeenCalledTimes(2);
    expect(wrapper.text()).not.toContain(
      "settings.provider_requires_attention",
    );
  });

  it("names the source it launches reconfiguration for", async () => {
    apiMock.getProviderConfig.mockResolvedValue({
      ...spotifyConfig(ProviderStatus.AUTH_REQUIRED),
      name: "My Spotify",
    });

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "spotify--test",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
      },
    });
    await flushPromises();

    await wrapper.get("button-stub").trigger("click");

    expect(eventbusMock.emit).toHaveBeenCalledWith(
      "setupFlowDialog",
      expect.objectContaining({
        kind: "reconfigure",
        instanceId: "spotify--test",
        name: "My Spotify",
      }),
    );
  });

  it("starts the troubleshooter at the source from the error banner", async () => {
    apiMock.getProviderConfig.mockResolvedValue({
      ...spotifyConfig(ProviderStatus.ERROR),
      name: "My Spotify",
      last_error: { error_code: 1, message: "Connection refused" },
    });

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "spotify--test",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
      },
    });
    await flushPromises();

    await wrapper
      .get('[data-testid="provider-error-troubleshoot"]')
      .trigger("click");

    expect(eventbusMock.emit).toHaveBeenCalledWith("setupFlowDialog", {
      kind: "troubleshoot",
      instanceId: "spotify--test",
      name: "My Spotify",
    });
  });

  it("renders a markdown link in the provider error banner", async () => {
    // a retired provider's message points at its replacement, so the link has
    // to survive into the banner
    const config = spotifyConfig(ProviderStatus.INCOMPATIBLE);
    config.last_error = {
      error_code: 1,
      message:
        "This provider is retired. Use the [Local Audio add-on](https://example.com/addon) instead.",
    };
    apiMock.getProviderConfig.mockResolvedValue(config);

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "spotify--test",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
        stubs: { ...providerDetailsStubs, MarkdownText: false },
      },
    });
    await flushPromises();

    const link = wrapper.get("a[href='https://example.com/addon']");
    expect(link.text()).toBe("Local Audio add-on");
  });

  it("names the source in the removal confirmation and toast", async () => {
    // a renamed provider must be removed under the name the user gave it, so
    // the custom name has to win over the manifest's "Spotify"
    const config = spotifyConfig(ProviderStatus.INCOMPATIBLE);
    config.name = "My Spotify";
    config.last_error = {
      error_code: 1,
      message: "This provider is retired.",
    };
    apiMock.getProviderConfig.mockResolvedValue(config);
    apiMock.removeProviderConfig.mockResolvedValue(undefined);

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "spotify--test",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
        stubs: providerDetailsStubs,
      },
    });
    await flushPromises();

    // the banner's only button is the destructive "remove" one
    await wrapper.get("button-stub").trigger("click");

    const removeCall = eventbusMock.emit.mock.calls.find(
      ([event]) => event === "deleteConfirmationDialog",
    );
    expect(removeCall?.[1].message).toBe(
      "settings.remove_provider_confirm_music",
    );
    // the stubbed t returns the key, so the name is checked where it is passed
    expect(i18nMock.t).toHaveBeenCalledWith(
      "settings.remove_provider_confirm_music",
      ["My Spotify"],
    );

    await removeCall?.[1].onConfirm();
    await flushPromises();

    expect(apiMock.removeProviderConfig).toHaveBeenCalledWith("spotify--test");
    expect(toastMock.success).toHaveBeenCalledWith("settings.provider_removed");
    expect(i18nMock.t).toHaveBeenCalledWith("settings.provider_removed", [
      "My Spotify",
    ]);
  });

  it("falls back to the default name when the source has no custom name", async () => {
    // an unloaded provider has no instance to read a name from, so the config's
    // default name has to carry it rather than the generic manifest name
    const config = spotifyConfig(ProviderStatus.INCOMPATIBLE);
    config.name = null;
    config.default_name = "Spotify (sam)";
    config.last_error = {
      error_code: 1,
      message: "This provider is retired.",
    };
    apiMock.getProviderConfig.mockResolvedValue(config);
    apiMock.removeProviderConfig.mockResolvedValue(undefined);

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "spotify--test",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
        stubs: providerDetailsStubs,
      },
    });
    await flushPromises();

    await wrapper.get("button-stub").trigger("click");

    expect(i18nMock.t).toHaveBeenCalledWith(
      "settings.remove_provider_confirm_music",
      ["Spotify (sam)"],
    );
  });

  it("saves a new name for the source and confirms it", async () => {
    apiMock.getProviderConfig.mockResolvedValue(
      spotifyConfig(ProviderStatus.LOADED),
    );
    // the server decides the stored name - here it deduplicates the one that
    // was typed - so the header has to show its answer, not what was sent
    const savedConfig = spotifyConfig(ProviderStatus.LOADED);
    savedConfig.name = "Kitchen Spotify (2)";
    apiMock.saveProviderConfig.mockResolvedValue(savedConfig);

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "spotify--test",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
        stubs: { ...providerDetailsStubs, ...renameDialogStubs },
      },
    });
    await flushPromises();

    // the stubbed $t returns the key, so the pencil's label is the key itself
    await wrapper
      .get('[aria-label="settings.set_custom_name"]')
      .trigger("click");
    await wrapper.get("input").setValue("Kitchen Spotify");
    await wrapper.get('[data-testid="provider-rename-save"]').trigger("click");
    await flushPromises();

    expect(apiMock.saveProviderConfig).toHaveBeenCalledWith(
      "spotify",
      { name: "Kitchen Spotify" },
      "spotify--test",
    );
    expect(wrapper.get("h2").text()).toBe("Kitchen Spotify (2)");
    expect(toastMock.success).toHaveBeenCalledWith("settings.provider_saved");
  });

  it("restores the previous name when renaming fails", async () => {
    const config = spotifyConfig(ProviderStatus.LOADED);
    config.name = "My Spotify";
    apiMock.getProviderConfig.mockResolvedValue(config);
    apiMock.saveProviderConfig.mockRejectedValue(new Error("Rename failed"));

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "spotify--test",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
        stubs: { ...providerDetailsStubs, ...renameDialogStubs },
      },
    });
    await flushPromises();

    await wrapper
      .get('[aria-label="settings.set_custom_name"]')
      .trigger("click");
    expect(wrapper.get("input").element.value).toBe("My Spotify");
    await wrapper.get("input").setValue("Kitchen Spotify");
    await wrapper.get('[data-testid="provider-rename-save"]').trigger("click");
    await flushPromises();

    expect(wrapper.get("h2").text()).toBe("My Spotify");
    // the api toasts a refused save itself
    expect(toastMock.error).not.toHaveBeenCalled();
  });

  it("ignores a second submission while a rename is still saving", async () => {
    let resolveSave: (config: ProviderConfig) => void = () => {};
    apiMock.getProviderConfig.mockResolvedValue(
      spotifyConfig(ProviderStatus.LOADED),
    );
    // held open so the dialog is still on screen, and submittable, while the
    // first rename is in flight
    apiMock.saveProviderConfig.mockImplementation(
      () =>
        new Promise<ProviderConfig>((resolve) => {
          resolveSave = resolve;
        }),
    );

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "spotify--test",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
        stubs: { ...providerDetailsStubs, ...renameDialogStubs },
      },
    });
    await flushPromises();

    await wrapper
      .get('[aria-label="settings.set_custom_name"]')
      .trigger("click");
    await wrapper.get("input").setValue("Kitchen Spotify");
    // the button first and the enter key second: the pending save disables the
    // button, so the key press is the entry point a second save could get in by
    await wrapper.get('[data-testid="provider-rename-save"]').trigger("click");
    await wrapper.get("form").trigger("submit");

    expect(apiMock.saveProviderConfig).toHaveBeenCalledTimes(1);

    const savedConfig = spotifyConfig(ProviderStatus.LOADED);
    savedConfig.name = "Kitchen Spotify";
    resolveSave(savedConfig);
    await flushPromises();

    expect(wrapper.get("h2").text()).toBe("Kitchen Spotify");
    expect(toastMock.success).toHaveBeenCalledTimes(1);
    expect(toastMock.success).toHaveBeenCalledWith("settings.provider_saved");
  });

  it("saves a rename from the enter key on the name field", async () => {
    apiMock.getProviderConfig.mockResolvedValue(
      spotifyConfig(ProviderStatus.LOADED),
    );
    const savedConfig = spotifyConfig(ProviderStatus.LOADED);
    savedConfig.name = "Kitchen Spotify";
    apiMock.saveProviderConfig.mockResolvedValue(savedConfig);

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "spotify--test",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
        stubs: { ...providerDetailsStubs, ...renameDialogStubs },
      },
    });
    await flushPromises();

    await wrapper
      .get('[aria-label="settings.set_custom_name"]')
      .trigger("click");
    await wrapper.get("input").setValue("Kitchen Spotify");
    // no save in flight, so the key press is the only thing that can submit;
    // enter in the field submits its form
    await wrapper.get("form").trigger("submit");
    await flushPromises();

    expect(apiMock.saveProviderConfig).toHaveBeenCalledTimes(1);
    expect(apiMock.saveProviderConfig).toHaveBeenCalledWith(
      "spotify",
      { name: "Kitchen Spotify" },
      "spotify--test",
    );
    expect(wrapper.get("h2").text()).toBe("Kitchen Spotify");
  });

  it("keeps a pending local edit and shows a toast when an action returns no entries", async () => {
    apiMock.getProviderConfig.mockResolvedValueOnce(
      spotifyConfig(ProviderStatus.LOADED),
    );
    apiMock.invokeProviderConfigAction.mockResolvedValueOnce([]);

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "spotify--test",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
      },
    });
    await flushPromises();

    // EditConfig edits the entry objects in place, so this is what a user
    // typing into the form leaves behind
    const editConfig = wrapper.findComponent({ name: "EditConfig" });
    const editedEntry = editConfig.props("configEntries")[0];
    editedEntry.value = "typed but not saved";

    await editConfig.vm.$emit("action", "do_thing", {}, false);
    await flushPromises();

    expect(apiMock.invokeProviderConfigAction).toHaveBeenCalledWith(
      "spotify--test",
      "do_thing",
    );
    const entriesAfter = editConfig.props("configEntries");
    expect(entriesAfter).toHaveLength(1);
    expect(entriesAfter[0]).toBe(editedEntry);
    expect(entriesAfter[0].value).toBe("typed but not saved");
    expect(apiMock.saveProviderConfig).not.toHaveBeenCalled();
    expect(toastMock.success).toHaveBeenCalledWith("settings.action_completed");
  });

  it("does not save when an immediate-apply action returns no entries", async () => {
    apiMock.getProviderConfig.mockResolvedValueOnce(
      spotifyConfig(ProviderStatus.LOADED),
    );
    apiMock.invokeProviderConfigAction.mockResolvedValueOnce([]);

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "spotify--test",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
      },
    });
    await flushPromises();

    const editConfig = wrapper.findComponent({ name: "EditConfig" });
    await editConfig.vm.$emit("action", "do_thing", {}, true);
    await flushPromises();

    expect(apiMock.saveProviderConfig).not.toHaveBeenCalled();
    expect(toastMock.success).toHaveBeenCalledWith("settings.action_completed");
  });

  it("still replaces the form when an action returns entries (transitional path)", async () => {
    apiMock.getProviderConfig.mockResolvedValueOnce(
      spotifyConfig(ProviderStatus.LOADED),
    );
    apiMock.invokeProviderConfigAction.mockResolvedValueOnce([
      {
        category: "generic",
        default_value: null,
        key: "new_field",
        label: "New field",
        options: [],
        required: false,
        type: ConfigEntryType.STRING,
        value: "server value",
      },
    ]);

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "spotify--test",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
      },
    });
    await flushPromises();

    const editConfig = wrapper.findComponent({ name: "EditConfig" });

    await editConfig.vm.$emit("action", "do_thing", {}, false);
    await flushPromises();

    expect(editConfig.props("configEntries")).toEqual([
      expect.objectContaining({
        key: "new_field",
        value: "server value",
      }),
    ]);
    expect(apiMock.saveProviderConfig).not.toHaveBeenCalled();
    expect(toastMock.success).not.toHaveBeenCalled();
  });

  it("returns to where the user came from after saving", async () => {
    routerMock.options.history.state.back = "/settings/players";

    await mountSavedProvider();

    expect(routerMock.back).toHaveBeenCalledOnce();
    expect(routerMock.push).not.toHaveBeenCalled();
  });

  it("sends an admin back to the music sources page after saving", async () => {
    const wrapper = await mountSavedProvider();

    expect(routerMock.push).toHaveBeenCalledWith({
      name: "musicsettings",
    });
    expect(wrapper.findComponent({ name: "EditConfig" }).exists()).toBe(true);
  });

  it("shows a refused save in the save error dialog only", async () => {
    const reason = "The value for Username is not valid.";
    apiMock.getProviderConfig.mockResolvedValue(
      spotifyConfig(ProviderStatus.LOADED),
    );
    apiMock.saveProviderConfig.mockRejectedValue(
      new ApiCommandError(reason, 1, reason),
    );
    const saveFailed = vi.fn();

    const wrapper = shallowMount(EditProvider, {
      props: {
        instanceId: "spotify--test",
      },
      global: {
        mocks: {
          $t: (key: string) => key,
        },
        stubs: {
          ...providerDetailsStubs,
          EditConfig: {
            name: "EditConfig",
            template: "<div />",
            methods: { saveFailed },
          },
        },
      },
    });
    await flushPromises();

    wrapper.findComponent({ name: "EditConfig" }).vm.$emit("submit", {});
    await flushPromises();

    expect(apiMock.saveProviderConfig).toHaveBeenCalledWith(
      "spotify",
      { enabled: true },
      "spotify--test",
      { suppressGlobalError: true },
    );
    const dialog = wrapper.findComponent(ProviderSaveErrorDialog);
    expect(dialog.props("open")).toBe(true);
    expect(dialog.props("message")).toBe(reason);
    expect(saveFailed).toHaveBeenCalledOnce();
    expect(toastMock.error).not.toHaveBeenCalled();
    expect(routerMock.push).not.toHaveBeenCalled();
  });

  it("sends a member back to the music sources page after saving", async () => {
    authMock.hasScope.mockImplementation(
      scopeChecker(BUILTIN_ROLE_SCOPES.user),
    );
    store.currentUser = user({ user_id: "member-id" });

    await mountSavedProvider({
      ...spotifyConfig(ProviderStatus.LOADED),
      access: {
        owner: "member-id",
        sharing: ProviderSharing.PRIVATE,
        shared_users: [],
        shared_playback: SharedPlayback.WITHOUT_OWN,
      },
    });

    expect(routerMock.push).toHaveBeenCalledWith({
      name: "musicsettings",
    });
  });

  it("sends a member away from a source it does not own", async () => {
    authMock.hasScope.mockImplementation(
      scopeChecker(BUILTIN_ROLE_SCOPES.user),
    );
    store.currentUser = user({ user_id: "member-id" });
    apiMock.getProviderConfig.mockResolvedValue({
      ...spotifyConfig(ProviderStatus.LOADED),
      access: {
        owner: "someone-else",
        sharing: ProviderSharing.MEMBERS,
        shared_users: [],
        shared_playback: SharedPlayback.WITHOUT_OWN,
      },
    });

    const wrapper = shallowMount(EditProvider, {
      props: { instanceId: "spotify--test" },
      global: {
        mocks: { $t: (key: string) => key },
        stubs: providerDetailsStubs,
      },
    });
    await flushPromises();

    // the options are never shown; the member lands back on the list
    expect(routerMock.replace).toHaveBeenCalledWith({
      name: "musicsettings",
    });
    expect(wrapper.findComponent({ name: "EditConfig" }).exists()).toBe(false);
  });

  it("lets a member open a source it owns", async () => {
    authMock.hasScope.mockImplementation(
      scopeChecker(BUILTIN_ROLE_SCOPES.user),
    );
    store.currentUser = user({ user_id: "member-id" });
    apiMock.getProviderConfig.mockResolvedValue({
      ...spotifyConfig(ProviderStatus.LOADED),
      access: {
        owner: "member-id",
        sharing: ProviderSharing.PRIVATE,
        shared_users: [],
        shared_playback: SharedPlayback.WITHOUT_OWN,
      },
    });

    const wrapper = shallowMount(EditProvider, {
      props: { instanceId: "spotify--test" },
      global: {
        mocks: { $t: (key: string) => key },
        stubs: providerDetailsStubs,
      },
    });
    await flushPromises();

    expect(routerMock.replace).not.toHaveBeenCalled();
    expect(wrapper.findComponent({ name: "EditConfig" }).exists()).toBe(true);
  });

  it.each([
    [true, true],
    [false, false],
  ])(
    "offers a member reconfiguration of its own source only when members may set up the provider (self service: %s)",
    async (selfService, offered) => {
      authMock.hasScope.mockImplementation(
        scopeChecker(BUILTIN_ROLE_SCOPES.user),
      );
      store.currentUser = user({ user_id: "member-id" });
      apiMock.providerManifests.spotify.self_service = selfService;
      apiMock.getProviderConfig.mockResolvedValue({
        ...spotifyConfig(ProviderStatus.LOADED),
        access: {
          owner: "member-id",
          sharing: ProviderSharing.PRIVATE,
          shared_users: [],
          shared_playback: SharedPlayback.WITHOUT_OWN,
        },
      });

      const wrapper = shallowMount(EditProvider, {
        props: { instanceId: "spotify--test" },
        global: {
          mocks: { $t: (key: string) => key },
          stubs: providerDetailsStubs,
        },
      });
      await flushPromises();

      expect(
        wrapper.find('[data-testid="provider-reconfigure"]').exists(),
      ).toBe(offered);
    },
  );
});

describe("EditProvider actions and sections", () => {
  it("offers what acts on the provider in the header menu, but not what the page shows itself", async () => {
    const wrapper = await mountProvider();

    expect(await visibleMenuLabels(wrapper)).toEqual([
      "settings.disable",
      "settings.reload",
      "settings.troubleshoot",
      "settings.remove_provider",
      "settings.reset_to_defaults",
    ]);
  });

  it("offers to add a group player for a provider that creates them", async () => {
    apiMock.getProvider.mockReturnValue({
      available: true,
      domain: "spotify",
      instance_id: "spotify--test",
      is_streaming_provider: null,
      name: "Spotify",
      supported_features: [ProviderFeature.CREATE_GROUP_PLAYER],
      supported_artist_types: [],
      owner: null,
      type: ProviderType.PLAYER,
    });
    const wrapper = await mountProvider();

    (await menuEntry(wrapper, "settings.add_group_player")).action?.();

    expect(eventbusMock.emit).toHaveBeenCalledWith("addGroupDialog", {
      provider: "spotify--test",
    });
  });

  it("lets a member enable its own disabled source", async () => {
    authMock.hasScope.mockImplementation(
      scopeChecker(BUILTIN_ROLE_SCOPES.user),
    );
    store.currentUser = user({ user_id: "member-id" });
    const wrapper = await mountProvider({
      ...spotifyConfig(
        ProviderStatus.DISABLED,
        "current value",
        undefined,
        false,
      ),
      access: {
        owner: "member-id",
        sharing: ProviderSharing.PRIVATE,
        shared_users: [],
        shared_playback: SharedPlayback.WITHOUT_OWN,
      },
    });

    expect(await visibleMenuLabels(wrapper)).toEqual([
      "settings.enable",
      "settings.reload",
      "settings.remove_provider",
      "settings.reset_to_defaults",
    ]);
    // the disabled banner offers it too
    expect(wrapper.getComponent(PlayerStatusBanner).props("actionLabel")).toBe(
      "settings.enable",
    );
  });

  it("offers an admin to enable a disabled provider from its banner", async () => {
    const wrapper = await mountProvider(
      spotifyConfig(ProviderStatus.DISABLED, "current value", undefined, false),
    );

    expect(wrapper.getComponent(PlayerStatusBanner).props("actionLabel")).toBe(
      "settings.enable",
    );
  });

  it("shows a loading overlay while enabling a provider from its banner", async () => {
    const pending = Promise.withResolvers<ProviderConfig>();
    apiMock.saveProviderConfig.mockReturnValueOnce(pending.promise);
    const wrapper = await mountProvider(
      spotifyConfig(ProviderStatus.DISABLED, "current value", undefined, false),
    );

    wrapper.getComponent(PlayerStatusBanner).vm.$emit("action");
    await wrapper.vm.$nextTick();

    expect(apiMock.saveProviderConfig).toHaveBeenCalledWith(
      "spotify",
      { enabled: true },
      "spotify--test",
    );
    expect(wrapper.find('[data-testid="loading-overlay"]').exists()).toBe(true);
    const overlayZIndex = Number(
      wrapper
        .get('[data-testid="loading-overlay"]')
        .classes()
        .join(" ")
        .match(/z-\[(\d+)\]/)?.[1],
    );
    for (const bar of [
      "mobile bottom navigation",
      "floating mobile player bar",
    ]) {
      const barZIndex = Number(
        globalCss.match(new RegExp(`^\\s*(\\d+)\\s+${bar}`, "m"))?.[1],
      );
      expect(barZIndex).toBeGreaterThan(0);
      expect(overlayZIndex).toBeGreaterThan(barZIndex);
    }
    expect(wrapper.getComponent(PlayerStatusBanner).props("loading")).toBe(
      true,
    );

    pending.resolve(spotifyConfig(ProviderStatus.LOADED));
    await flushPromises();
    expect(wrapper.find('[data-testid="loading-overlay"]').exists()).toBe(
      false,
    );
    expect(wrapper.findComponent(PlayerStatusBanner).exists()).toBe(false);
  });

  it("removes the loading overlay and keeps the banner when enabling fails", async () => {
    const pending = Promise.withResolvers<ProviderConfig>();
    apiMock.saveProviderConfig.mockReturnValueOnce(pending.promise);
    const wrapper = await mountProvider(
      spotifyConfig(ProviderStatus.DISABLED, "current value", undefined, false),
    );

    wrapper.getComponent(PlayerStatusBanner).vm.$emit("action");
    await wrapper.vm.$nextTick();
    expect(wrapper.find('[data-testid="loading-overlay"]').exists()).toBe(true);
    pending.reject(new Error("Enable failed"));
    await flushPromises();

    expect(wrapper.find('[data-testid="loading-overlay"]').exists()).toBe(
      false,
    );
    expect(wrapper.getComponent(PlayerStatusBanner).props("loading")).toBe(
      false,
    );
  });

  it("shows a loading overlay while saving provider settings", async () => {
    const pending = Promise.withResolvers<ProviderConfig>();
    apiMock.saveProviderConfig.mockReturnValueOnce(pending.promise);
    const wrapper = await mountProvider();

    wrapper.findComponent({ name: "EditConfig" }).vm.$emit("submit", {});
    await wrapper.vm.$nextTick();
    expect(wrapper.find('[data-testid="loading-overlay"]').exists()).toBe(true);
    pending.resolve(spotifyConfig(ProviderStatus.LOADED));
    await flushPromises();
    expect(wrapper.find('[data-testid="loading-overlay"]').exists()).toBe(
      false,
    );
  });

  it("reloads the provider from the header menu", async () => {
    apiMock.reloadProvider.mockResolvedValue(undefined);
    const wrapper = await mountProvider();

    (await menuEntry(wrapper, "settings.reload")).action?.();
    await flushPromises();

    expect(apiMock.reloadProvider).toHaveBeenCalledWith("spotify--test");
    expect(toastMock.success).toHaveBeenCalledWith(
      "settings.provider_reloading",
    );
  });

  it("removes the provider from the header menu and leaves its page", async () => {
    apiMock.removeProviderConfig.mockResolvedValue(undefined);
    const discardChanges = vi.fn();
    const wrapper = await mountProvider(spotifyConfig(ProviderStatus.LOADED), {
      EditConfig: {
        name: "EditConfig",
        methods: { discardChanges },
        template: "<div />",
      },
    });

    (await menuEntry(wrapper, "settings.remove_provider")).action?.();
    const removeCall = eventbusMock.emit.mock.calls.find(
      ([event]) => event === "deleteConfirmationDialog",
    );
    await removeCall?.[1].onConfirm();
    await flushPromises();

    expect(apiMock.removeProviderConfig).toHaveBeenCalledWith("spotify--test");
    // unsaved edits have nothing left to save to, so they must not hold the way out
    expect(discardChanges).toHaveBeenCalled();
    // the page of the removed source is replaced, so back cannot return to it
    expect(routerMock.replace).toHaveBeenCalledWith({
      name: "musicsettings",
    });
    expect(routerMock.push).not.toHaveBeenCalled();
  });

  it("asks for no settings of a source once its removal has started", async () => {
    // the server announces the removal right before or right after it answers
    apiMock.removeProviderConfig.mockImplementation(async () => {
      providersUpdated?.();
    });
    const wrapper = await mountProvider(spotifyConfig(ProviderStatus.LOADED), {
      EditConfig: {
        name: "EditConfig",
        methods: { discardChanges: vi.fn() },
        template: "<div />",
      },
    });
    apiMock.getProviderConfig.mockClear();

    (await menuEntry(wrapper, "settings.remove_provider")).action?.();
    const removeCall = eventbusMock.emit.mock.calls.find(
      ([event]) => event === "deleteConfirmationDialog",
    );
    await removeCall?.[1].onConfirm();
    providersUpdated?.();
    await flushPromises();

    expect(toastMock.success).toHaveBeenCalledWith("settings.provider_removed");
    expect(toastMock.error).not.toHaveBeenCalled();
    expect(apiMock.getProviderConfig).not.toHaveBeenCalled();
  });

  it("keeps following a source that could not be removed", async () => {
    apiMock.removeProviderConfig.mockRejectedValue(new Error("not removed"));
    const wrapper = await mountProvider();
    apiMock.getProviderConfig.mockClear();

    (await menuEntry(wrapper, "settings.remove_provider")).action?.();
    const removeCall = eventbusMock.emit.mock.calls.find(
      ([event]) => event === "deleteConfirmationDialog",
    );
    await removeCall?.[1].onConfirm();
    providersUpdated?.();
    await flushPromises();

    expect(toastMock.error).toHaveBeenCalledWith("Error: not removed");
    expect(apiMock.getProviderConfig).toHaveBeenCalledExactlyOnceWith(
      "spotify--test",
    );
  });

  it("leaves another source opened during a removal untouched", async () => {
    let finishRemoval: () => void = () => {};
    apiMock.removeProviderConfig.mockReturnValue(
      new Promise<void>((resolve) => (finishRemoval = resolve)),
    );
    const discardChanges = vi.fn();
    const removed = spotifyConfig(ProviderStatus.LOADED);
    removed.name = "Old Spotify";
    const wrapper = await mountProvider(removed, {
      EditConfig: {
        name: "EditConfig",
        methods: { discardChanges },
        template: "<div />",
      },
    });

    (await menuEntry(wrapper, "settings.remove_provider")).action?.();
    const removeCall = eventbusMock.emit.mock.calls.find(
      ([event]) => event === "deleteConfirmationDialog",
    );
    const removal = removeCall?.[1].onConfirm();

    // the user opens another source before the server confirms the removal
    const other = spotifyConfig(
      ProviderStatus.LOADED,
      "current value",
      undefined,
      true,
      "spotify--other",
    );
    other.name = "New Spotify";
    apiMock.getProviderConfig.mockResolvedValue(other);
    await wrapper.setProps({ instanceId: "spotify--other" });
    await flushPromises();
    finishRemoval();
    await removal;
    await flushPromises();

    // the stubbed t returns the key, so the name is checked where it is passed
    expect(i18nMock.t).toHaveBeenCalledWith("settings.provider_removed", [
      "Old Spotify",
    ]);
    expect(discardChanges).not.toHaveBeenCalled();
    expect(routerMock.push).not.toHaveBeenCalled();
    expect(routerMock.replace).not.toHaveBeenCalled();
  });

  it("shows the sections of the source with its access summary", async () => {
    const wrapper = await mountProvider();

    const links = wrapper.findComponent({ name: "ProviderSettingsLinks" });
    expect(links.props("config").instance_id).toBe("spotify--test");
    expect(links.props("accessSummary")).toBe(
      "settings.source_access.household · settings.source_access.options.everyone",
    );
  });

  it("opens the access dialog from its section and shows the saved access", async () => {
    const wrapper = await mountProvider();
    const links = wrapper.findComponent({ name: "ProviderSettingsLinks" });

    links.vm.$emit("access");
    await flushPromises();

    const dialog = wrapper.findComponent({ name: "ProviderAccessDialog" });
    expect(dialog.props("open")).toBe(true);
    expect(dialog.props("config").instance_id).toBe("spotify--test");
    expect(dialog.props("users")).toEqual([]);
    expect(dialog.props("canChangeOwner")).toBe(true);

    dialog.vm.$emit("saved", {
      ...spotifyConfig(ProviderStatus.LOADED),
      access: {
        owner: null,
        sharing: ProviderSharing.MEMBERS,
        shared_users: [],
      },
    });
    await flushPromises();

    expect(links.props("accessSummary")).toBe(
      "settings.source_access.household · settings.source_access.options.members",
    );
  });

  it.each([
    [ProviderType.MUSIC, 1],
    [ProviderType.PLAYER, 0],
  ])(
    "lists the users only for a source with an access section (%s)",
    async (type, calls) => {
      await mountProvider({ ...spotifyConfig(ProviderStatus.LOADED), type });

      expect(apiMock.getAllUsers).toHaveBeenCalledTimes(calls);
    },
  );

  it("lets a member share its own source with the members it may share with", async () => {
    authMock.hasScope.mockImplementation(
      scopeChecker(BUILTIN_ROLE_SCOPES.user),
    );
    store.currentUser = user({ user_id: "member-id" });
    const wrapper = await mountProvider({
      ...spotifyConfig(ProviderStatus.LOADED),
      access: {
        owner: "member-id",
        sharing: ProviderSharing.PRIVATE,
        shared_users: [],
        shared_playback: SharedPlayback.WITHOUT_OWN,
      },
    });

    wrapper.findComponent({ name: "ProviderSettingsLinks" }).vm.$emit("access");
    await flushPromises();

    const dialog = wrapper.findComponent({ name: "ProviderAccessDialog" });
    expect(apiMock.getAllUsers).not.toHaveBeenCalled();
    expect(dialog.props("users")).toBeNull();
    expect(dialog.props("shareCandidates")).toEqual([]);
    expect(dialog.props("canChangeOwner")).toBe(false);
  });
});

describe("EditProvider header menu on a phone", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("starts with the actions of the footer, which a phone hides", async () => {
    onScreen(true);
    const wrapper = await mountProvider();

    expect(await visibleMenuLabels(wrapper)).toEqual([
      "settings.reconfigure",
      "settings.documentation",
      "settings.known_issues",
      "settings.provider_get_help",
      "settings.disable",
      "settings.reload",
      "settings.troubleshoot",
      "settings.remove_provider",
      "settings.reset_to_defaults",
    ]);
  });

  it("reconfigures the provider like the footer does", async () => {
    onScreen(true);
    const wrapper = await mountProvider();

    await wrapper.get('[data-testid="provider-reconfigure"]').trigger("click");
    (await menuEntry(wrapper, "settings.reconfigure")).action?.();

    const [fromFooter, fromMenu] = eventbusMock.emit.mock.calls
      .filter(([event]) => event === "setupFlowDialog")
      .map(([, payload]) => payload);
    expect(fromFooter).toMatchObject({
      kind: "reconfigure",
      instanceId: "spotify--test",
      name: "Spotify",
    });
    expect(fromMenu).toEqual({
      ...fromFooter,
      onFlowEnded: expect.any(Function),
    });
  });

  it.each([
    ["settings.documentation", "provider-documentation"],
    ["settings.known_issues", "provider-known-issues"],
    ["settings.provider_get_help", "provider-get-help"],
  ])("opens %s where the footer links to", async (label, testId) => {
    onScreen(true);
    const wrapper = await mountProvider();

    (await menuEntry(wrapper, label)).action?.();

    expect(openLinkInNewTabMock).toHaveBeenCalledWith(
      wrapper.get(`[data-testid="${testId}"]`).attributes("href"),
    );
  });

  it("leaves reconfiguring out for a provider that cannot be reconfigured", async () => {
    apiMock.providerManifests.spotify.has_setup_flow = false;
    onScreen(true);
    const wrapper = await mountProvider();

    expect((await visibleMenuLabels(wrapper)).slice(0, 3)).toEqual([
      "settings.documentation",
      "settings.known_issues",
      "settings.provider_get_help",
    ]);
  });

  it("leaves the documentation out for a provider without it", async () => {
    apiMock.providerManifests.spotify.documentation = "";
    onScreen(true);
    const wrapper = await mountProvider();

    expect((await visibleMenuLabels(wrapper)).slice(0, 3)).toEqual([
      "settings.reconfigure",
      "settings.known_issues",
      "settings.provider_get_help",
    ]);
  });

  it("leaves the known issues out for a community provider", async () => {
    apiMock.providerManifests.spotify.tier = ProviderTier.COMMUNITY;
    onScreen(true);
    const wrapper = await mountProvider();

    expect((await visibleMenuLabels(wrapper)).slice(0, 3)).toEqual([
      "settings.reconfigure",
      "settings.documentation",
      "settings.provider_get_help",
    ]);
  });

  it("opens the calibration page of the Sendspin provider like the footer does", async () => {
    onScreen(true);
    const wrapper = await mountProvider(sendspinConfig());

    (
      await menuEntry(wrapper, "providers.sendspin.calibration.open")
    ).action?.();

    expect(routerMock.push).toHaveBeenCalledWith({ name: "sendspin-sync" });
  });

  it("keeps the actions of the footer out of the menu on a desktop", async () => {
    onScreen(false);
    const wrapper = await mountProvider();

    expect(await visibleMenuLabels(wrapper)).toEqual([
      "settings.disable",
      "settings.reload",
      "settings.troubleshoot",
      "settings.remove_provider",
      "settings.reset_to_defaults",
    ]);
  });
});

/**
 * The config of the Sendspin provider, which ships with the server.
 */
function sendspinConfig(): ProviderConfig {
  return providerConfig({
    domain: "sendspin",
    instance_id: "sendspin",
    status: ProviderStatus.LOADED,
    type: ProviderType.PLAYER,
  });
}

/**
 * The spotify provider config these tests load, with a single `account` entry.
 */
function spotifyConfig(
  status: ProviderStatus,
  account: string = "current value",
  accountOptions?: { title: string; value: string }[],
  enabled: boolean = true,
  instanceId: string = "spotify--test",
): ProviderConfig {
  return providerConfig({
    domain: "spotify",
    enabled,
    instance_id: instanceId,
    last_error:
      status === ProviderStatus.AUTH_REQUIRED
        ? {
            error_code: 1,
            message: "Authentication required",
          }
        : null,
    status,
    values: {
      account: {
        category: "generic",
        default_value: null,
        key: "account",
        label: "Account",
        options: accountOptions ?? [],
        required: false,
        type: ConfigEntryType.STRING,
        value: account,
      },
    },
  });
}

/**
 * Mounts the provider page and saves the form, so the redirect it performs
 * afterwards is assertable.
 */
async function mountSavedProvider(
  config: ProviderConfig = spotifyConfig(ProviderStatus.LOADED),
) {
  apiMock.getProviderConfig.mockResolvedValue(config);
  apiMock.saveProviderConfig.mockResolvedValue(config);

  const wrapper = shallowMount(EditProvider, {
    props: {
      instanceId: "spotify--test",
    },
    global: {
      mocks: {
        $t: (key: string) => key,
      },
      stubs: providerDetailsStubs,
    },
  });
  await flushPromises();

  wrapper.findComponent({ name: "EditConfig" }).vm.$emit("submit", {});
  await flushPromises();
  return wrapper;
}

/**
 * Mounts the provider page the way the settings layout does, and hands back the
 * name it publishes for the breadcrumb above it.
 */
function mountFramedProvider(instanceId: string = "spotify--test") {
  let publishedName: Ref<string> | undefined;
  const SettingsFrame = defineComponent({
    setup() {
      publishedName = provideEditedProviderName();
      return () => h(EditProvider, { instanceId });
    },
  });

  const wrapper = shallowMount(SettingsFrame, {
    global: {
      mocks: {
        $t: (key: string) => key,
      },
      // the page itself is what this frame is here to mount; everything below
      // it stays stubbed
      stubs: { ...providerDetailsStubs, EditProvider: false },
    },
  });
  return { wrapper, publishedName: publishedName! };
}

/**
 * Opens the header menu of the page and hands back its entry with the given
 * label.
 */
async function menuEntry(
  wrapper: VueWrapper,
  label: string,
): Promise<ContextMenuItem> {
  const entry = (await openHeaderMenu(wrapper)).find(
    (item) => item.label === label,
  );
  if (!entry) throw new Error(`no menu entry labeled ${label}`);
  return entry;
}

/**
 * Opens the header menu of the page and hands back the entries it offers.
 */
async function openHeaderMenu(wrapper: VueWrapper): Promise<ContextMenuItem[]> {
  await wrapper.get('[data-testid="provider-menu"]').trigger("click");
  const call = eventbusMock.emit.mock.calls
    .filter(([event]) => event === "contextmenu")
    .at(-1);
  if (!call) throw new Error("contextmenu was not emitted");
  return call[1].items;
}

/**
 * Mounts the provider page for the given config, once it has loaded.
 */
async function mountProvider(
  config: ProviderConfig = spotifyConfig(ProviderStatus.LOADED),
  stubs: Record<string, unknown> = {},
) {
  apiMock.getProviderConfig.mockResolvedValue(config);
  const wrapper = shallowMount(EditProvider, {
    props: { instanceId: config.instance_id },
    global: {
      mocks: { $t: (key: string) => key },
      stubs: { ...providerDetailsStubs, ...stubs },
    },
  });
  await flushPromises();
  return wrapper;
}

/**
 * Shows the page on a phone, below Tailwind's sm breakpoint, or on a desktop.
 */
function onScreen(phone: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: phone && query === "(width < 40rem)",
      addEventListener: () => {},
      removeEventListener: () => {},
    })),
  );
}

/**
 * Opens the header menu of the page and hands back the labels of the entries
 * it shows.
 */
async function visibleMenuLabels(wrapper: VueWrapper): Promise<string[]> {
  return (await openHeaderMenu(wrapper))
    .filter((item) => !item.hide)
    .map((item) => item.label);
}

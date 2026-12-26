import AddProviderDialog from "@/views/settings/AddProviderDialog.vue";
import {
  enableAutoUnmount,
  flushPromises,
  mount,
  type VueWrapper,
} from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CatalogRecommendationReason,
  ProviderOffering,
  ProviderStage,
  ProviderTier,
  ProviderType,
} from "@/plugins/api/interfaces";
import { eventbus } from "@/plugins/eventbus";
import { providerConfig } from "../fixtures/providerConfig";
import { providerManifest } from "../fixtures/providerManifest";

const { apiMock, i18nMock, routeMock, storeMock } = vi.hoisted(() => ({
  apiMock: {
    providerManifests: {} as Record<string, unknown>,
    providers: {},
    getProviderConfigs: vi.fn(),
    getCatalogRecommendations: vi.fn(),
    getProvider: vi.fn(),
    getProviderName: vi.fn(),
  },
  // a spy that returns the key, so the interpolation arguments a message is
  // given stay assertable
  i18nMock: {
    t: vi.fn((key: string) => key),
  },
  routeMock: {
    query: {} as Record<string, string>,
  },
  storeMock: {
    isTouchscreen: false,
    dialogActive: false,
  },
}));

vi.mock("@/plugins/api", () => ({ api: apiMock, default: apiMock }));
vi.mock("@/plugins/store", () => ({ store: storeMock }));
vi.mock("@/plugins/i18n", () => ({ $t: i18nMock.t }));
vi.mock("vue-router", () => ({ useRoute: () => routeMock }));

// an open dialog keeps document-level focus trap listeners, so tear it down
// even when an assertion fails
enableAutoUnmount(afterEach);

const originalInnerWidth = Object.getOwnPropertyDescriptor(
  window,
  "innerWidth",
);

afterEach(() => {
  if (originalInnerWidth) {
    Object.defineProperty(window, "innerWidth", originalInnerWidth);
  } else {
    Reflect.deleteProperty(window, "innerWidth");
  }
  window.dispatchEvent(new Event("resize"));
});

beforeEach(() => {
  vi.clearAllMocks();
  routeMock.query = {};
  storeMock.isTouchscreen = false;
  storeMock.dialogActive = false;
  apiMock.getProviderConfigs.mockResolvedValue([]);
  apiMock.getCatalogRecommendations.mockResolvedValue([]);
  apiMock.providerManifests = {
    spotify: providerManifest({ domain: "spotify", name: "Spotify" }),
  };
  document.body.innerHTML = "";
});

const PLUGIN_MANIFESTS = {
  party: providerManifest({
    domain: "party",
    name: "Party",
    type: ProviderType.PLUGIN,
  }),
  spotify_connect: providerManifest({
    domain: "spotify_connect",
    name: "Spotify Connect",
    type: ProviderType.PLUGIN,
    stage: ProviderStage.BETA,
  }),
  airplay_receiver: providerManifest({
    domain: "airplay_receiver",
    name: "AirPlay Receiver",
    type: ProviderType.PLUGIN,
    stage: ProviderStage.ALPHA,
  }),
  spotify: providerManifest({ domain: "spotify", name: "Spotify" }),
};

describe("AddProviderDialog", () => {
  it("lists the providers by name when the server suggests nothing", async () => {
    apiMock.providerManifests = PLUGIN_MANIFESTS;
    apiMock.getCatalogRecommendations.mockRejectedValue(new Error("refused"));
    routeMock.query = { types: ProviderType.PLUGIN };

    await openDialog();

    expect(providerNames()).toEqual([
      "AirPlay Receiver",
      "Party",
      "Spotify Connect",
    ]);
  });

  it("lists the providers the server calls popular first, in its order, without hiding the others", async () => {
    apiMock.getCatalogRecommendations.mockResolvedValue([
      { domain: "party", reason: CatalogRecommendationReason.DISCOVERED },
      {
        domain: "airplay_receiver",
        reason: CatalogRecommendationReason.POPULAR,
      },
      {
        domain: "spotify_connect",
        reason: CatalogRecommendationReason.POPULAR,
      },
    ]);
    apiMock.providerManifests = PLUGIN_MANIFESTS;
    routeMock.query = { types: ProviderType.PLUGIN };

    await openDialog();

    expect(providerNames()).toEqual([
      "AirPlay Receiver",
      "Spotify Connect",
      "Party",
    ]);
  });

  it("focuses the search field on a non-touch device", async () => {
    await openDialog();

    expect(document.activeElement).toBe(searchField());
  });

  it("leaves the search field alone on a touch device", async () => {
    storeMock.isTouchscreen = true;

    await openDialog();

    // focusing the search field would open the on-screen keyboard over the
    // provider list, so the dialog itself takes focus instead
    expect(document.activeElement).not.toBe(searchField());
    expect(document.activeElement).toBe(
      document.querySelector("[data-slot='dialog-content']"),
    );
  });

  it("keeps the search field above the scrolling list", async () => {
    await openDialog();

    const list = document.querySelector("[data-testid='provider-list']")!;

    // the list scrolls on its own, so the search stays in view above it
    expect(list.classList.contains("overflow-y-auto")).toBe(true);
    expect(list.querySelector("[data-testid='provider-row']")).not.toBeNull();
    expect(
      searchField()!.compareDocumentPosition(list) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("offers the stage filter on a wide screen", async () => {
    await openDialog();

    expect(document.querySelector("faceted-filter-stub")).not.toBeNull();
  });

  it("leaves the stage filter out on a phone-sized screen", async () => {
    setScreenWidth(390);

    await openDialog();

    // the search takes the whole row there; the filter would only crowd it
    expect(document.querySelector("faceted-filter-stub")).toBeNull();
  });

  it("drops a chosen stage along with the filter when the screen turns phone-sized", async () => {
    apiMock.providerManifests = {
      soundcloud: providerManifest({
        domain: "soundcloud",
        name: "SoundCloud",
        stage: ProviderStage.BETA,
      }),
      spotify: providerManifest({ domain: "spotify", name: "Spotify" }),
    };
    const wrapper = await openDialog();
    wrapper
      .findComponent({ name: "FacetedFilter" })
      .vm.$emit("update:modelValue", [ProviderStage.BETA]);
    await flushPromises();
    expect(providerNames()).toEqual(["SoundCloud"]);

    setScreenWidth(390);
    await flushPromises();

    // nothing on screen would explain a list that stays filtered
    expect(document.querySelector("faceted-filter-stub")).toBeNull();
    expect(providerNames()).toEqual(["SoundCloud", "Spotify"]);
  });

  it("starts the setup flow once when the provider name is activated", async () => {
    const emit = vi.spyOn(eventbus, "emit");
    const wrapper = await openDialog();

    document
      .querySelector<HTMLElement>("[data-testid='provider-open']")
      ?.click();
    await flushPromises();

    // the name button is nested in the row, which opens the flow on its own click
    expect(
      emit.mock.calls.filter(([name]) => name === "setupFlowDialog"),
    ).toEqual([["setupFlowDialog", { kind: "provider", domain: "spotify" }]]);
    expect(wrapper.emitted("update:show")?.at(-1)).toEqual([false]);
    emit.mockRestore();
  });

  it("labels the stage badge from the translated stage key", async () => {
    apiMock.providerManifests = {
      soundcloud: providerManifest({
        domain: "soundcloud",
        name: "SoundCloud",
        stage: ProviderStage.UNMAINTAINED,
      }),
    };

    await openDialog();

    expect(
      document.querySelector("[data-slot='badge']")?.textContent?.trim(),
    ).toBe("settings.stage.options.unmaintained");
  });

  it("omits a deprecated provider from the list", async () => {
    apiMock.providerManifests = {
      local_audio: providerManifest({
        domain: "local_audio",
        name: "Local Audio Out",
        stage: ProviderStage.DEPRECATED,
      }),
      spotify: providerManifest({ domain: "spotify", name: "Spotify" }),
    };

    await openDialog();

    // a retired provider can no longer be set up, so it must not be offered
    expect(providerNames()).toEqual(["Spotify"]);
  });

  it("omits the stage badge for a stable provider", async () => {
    // stable is the norm, so a badge would be noise on nearly every row
    await openDialog();

    expect(document.querySelector("[data-slot='badge']")).toBeNull();
  });

  it("omits the stage badge for a manifest without a stage", async () => {
    apiMock.providerManifests = {
      spotify: providerManifest({
        domain: "spotify",
        name: "Spotify",
        stage: undefined as unknown as ProviderStage,
      }),
    };

    await openDialog();

    expect(document.querySelector("[data-slot='badge']")).toBeNull();
  });

  it("names the maintainers of a community provider under its description", async () => {
    apiMock.providerManifests = {
      soundcloud: providerManifest({
        domain: "soundcloud",
        name: "SoundCloud",
        tier: ProviderTier.COMMUNITY,
        codeowners: ["@jane", "@music-assistant", "@john"],
      }),
    };

    await openDialog();

    // the title row keeps to the name; the Community badge leads the last line
    expect(
      document.querySelector("[data-slot='item-title'] [data-slot='badge']"),
    ).toBeNull();
    expect(
      document
        .querySelector(
          "[data-testid='provider-maintainers'] [data-slot='badge']",
        )
        ?.textContent?.trim(),
    ).toBe("settings.provider_community");
    expect(i18nMock.t).toHaveBeenCalledWith("settings.provider_maintained_by", {
      maintainers: "@jane, @john",
    });
  });

  it("names the maintainers of a core provider without the Community badge", async () => {
    apiMock.providerManifests = {
      spotify: providerManifest({
        domain: "spotify",
        name: "Spotify",
        codeowners: ["@music-assistant", "@jane"],
      }),
    };

    await openDialog();

    const line = document.querySelector("[data-testid='provider-maintainers']");
    expect(line?.textContent?.trim()).toBe("settings.provider_maintained_by");
    expect(line?.querySelector("[data-slot='badge']")).toBeNull();
    expect(i18nMock.t).toHaveBeenCalledWith("settings.provider_maintained_by", {
      maintainers: "@jane",
    });
  });

  it("adds no maintainer line to a provider only the project owns", async () => {
    apiMock.providerManifests = {
      spotify: providerManifest({
        domain: "spotify",
        name: "Spotify",
        codeowners: ["@music-assistant"],
      }),
    };

    await openDialog();

    expect(
      document.querySelector("[data-testid='provider-maintainers']"),
    ).toBeNull();
  });

  it("prefers the provider type prop over the route query", async () => {
    routeMock.query = { types: ProviderType.PLAYER };
    apiMock.providerManifests = {
      sonos: providerManifest({
        domain: "sonos",
        name: "Sonos",
        type: ProviderType.PLAYER,
      }),
      spotify: providerManifest({ domain: "spotify", name: "Spotify" }),
    };

    await openDialog({ providerType: ProviderType.MUSIC });

    expect(
      document.querySelector("[data-slot='dialog-title']")?.textContent,
    ).toBe("settings.add_music_provider");
    expect(providerNames()).toEqual(["Spotify"]);
  });

  it("offers the sign-in methods to add when asked for them", async () => {
    apiMock.providerManifests = {
      hass_auth: providerManifest({
        domain: "hass_auth",
        name: "Home Assistant",
        type: ProviderType.AUTH,
        builtin: true,
        depends_on: "hass",
      }),
      oidc: providerManifest({
        domain: "oidc",
        name: "OpenID Connect",
        type: ProviderType.AUTH,
        multi_instance: true,
      }),
      spotify: providerManifest({ domain: "spotify", name: "Spotify" }),
    };

    await openDialog({ providerType: ProviderType.AUTH });

    expect(
      document.querySelector("[data-slot='dialog-title']")?.textContent,
    ).toBe("settings.sign_in_methods.add");
    expect(providerNames()).toEqual(["OpenID Connect"]);
  });

  it("offers only multi-instance providers when restricted", async () => {
    apiMock.providerManifests = {
      filesystem_smb: providerManifest({
        domain: "filesystem_smb",
        name: "SMB share",
      }),
      spotify: providerManifest({
        domain: "spotify",
        name: "Spotify",
        multi_instance: true,
      }),
    };

    await openDialog({ multiInstanceOnly: true });

    expect(providerNames()).toEqual(["Spotify"]);
  });

  it("offers only providers that members may set up when restricted", async () => {
    apiMock.providerManifests = {
      filesystem_local: providerManifest({
        domain: "filesystem_local",
        name: "Local disk",
        multi_instance: true,
        self_service: false,
      }),
      spotify: providerManifest({
        domain: "spotify",
        name: "Spotify",
        multi_instance: true,
      }),
    };

    await openDialog({ multiInstanceOnly: true, selfServiceOnly: true });

    expect(providerNames()).toEqual(["Spotify"]);
  });

  it("offers only the plugins that bring AI or speech when restricted", async () => {
    apiMock.providerManifests = {
      ...PLUGIN_MANIFESTS,
      openai_compatible: providerManifest({
        domain: "openai_compatible",
        name: "OpenAI Compatible",
        type: ProviderType.PLUGIN,
        provides: [ProviderOffering.AI],
      }),
      openai_tts: providerManifest({
        domain: "openai_tts",
        name: "OpenAI TTS",
        type: ProviderType.PLUGIN,
        provides: [ProviderOffering.TTS],
      }),
    };

    await openDialog({
      providerType: ProviderType.PLUGIN,
      aiServiceOnly: true,
    });

    expect(
      document.querySelector("[data-slot='dialog-title']")?.textContent,
    ).toBe("settings.ai.add_service");
    expect(providerNames()).toEqual(["OpenAI Compatible", "OpenAI TTS"]);
  });

  it("does not fetch the provider configs while hidden", async () => {
    const wrapper = mount(AddProviderDialog, {
      props: { show: false },
      attachTo: document.body,
      global: {
        mocks: { $t: (key: string) => key },
        stubs: { FacetedFilter: true, ProviderIcon: true },
      },
    });
    await flushPromises();

    // a dialog nobody opened must not issue a config/providers request
    expect(apiMock.getProviderConfigs).not.toHaveBeenCalled();

    await wrapper.setProps({ show: true });
    await flushPromises();

    // opening it loads the configs the list needs
    expect(apiMock.getProviderConfigs).toHaveBeenCalled();
  });
});

describe("AddProviderDialog provider dependencies", () => {
  const nativeConfirm = vi.fn();

  beforeEach(() => {
    apiMock.providerManifests = {
      spotify_connect: providerManifest({
        domain: "spotify_connect",
        name: "Spotify Connect",
        depends_on: "spotify",
      }),
    };
    // not running, which says nothing about whether it is set up
    apiMock.getProvider.mockReturnValue(undefined);
    apiMock.getProviderName.mockReturnValue("Spotify");
    nativeConfirm.mockReset();
    // the test environment has no window.confirm, so a native popup would throw
    // here; the stub turns that into a readable assertion instead
    vi.stubGlobal("confirm", nativeConfirm);
    vi.spyOn(eventbus, "emit");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.mocked(eventbus.emit).mockRestore();
  });

  it("says under its name which provider it needs", async () => {
    await openDialog();

    expect(
      document.querySelector("[data-testid='provider-needs']")?.textContent,
    ).toContain("settings.provider_needs");
    expect(i18nMock.t).toHaveBeenCalledWith("settings.provider_needs", [
      "Spotify",
    ]);
  });

  it("sets up the provider it needs first, then continues with this one", async () => {
    const wrapper = await openDialog();

    document
      .querySelector<HTMLElement>("[data-testid='provider-row']")
      ?.click();
    await flushPromises();

    expect(nativeConfirm).not.toHaveBeenCalled();
    expect(emitted("deleteConfirmationDialog")).toBeUndefined();
    expect(apiMock.getProviderConfigs).toHaveBeenCalledWith(
      undefined,
      "spotify",
    );
    expect(emitted("setupFlowDialog")).toEqual({
      kind: "provider",
      domain: "spotify",
      continueWith: { domain: "spotify_connect" },
    });
    expect(wrapper.emitted("update:show")?.at(-1)).toEqual([false]);
  });

  it("does not set up again a provider it needs that is set up but not running", async () => {
    apiMock.getProviderConfigs.mockImplementation(
      async (_type?: ProviderType, domain?: string) =>
        domain === "spotify" ? [providerConfig({ domain: "spotify" })] : [],
    );
    await openDialog();

    document
      .querySelector<HTMLElement>("[data-testid='provider-row']")
      ?.click();
    await flushPromises();

    expect(emitted("setupFlowDialog")).toEqual({
      kind: "provider",
      domain: "spotify_connect",
    });
  });
});

function setScreenWidth(width: number) {
  Object.defineProperty(window, "innerWidth", {
    value: width,
    writable: true,
    configurable: true,
  });
  window.dispatchEvent(new Event("resize"));
}

function searchField() {
  return document.querySelector("[data-slot='input-group-control']");
}

function providerNames() {
  return [...document.querySelectorAll("[data-testid='provider-open']")].map(
    (el) => el.textContent,
  );
}

async function openDialog(
  props: {
    providerType?: ProviderType;
    multiInstanceOnly?: boolean;
    selfServiceOnly?: boolean;
    aiServiceOnly?: boolean;
  } = {},
): Promise<VueWrapper> {
  const wrapper = mount(AddProviderDialog, {
    props: { ...props, show: false },
    attachTo: document.body,
    global: {
      mocks: { $t: (key: string) => key },
      stubs: {
        FacetedFilter: true,
        ProviderIcon: true,
      },
    },
  });
  await wrapper.setProps({ show: true });
  await flushPromises();
  return wrapper;
}

function emitted(event: string) {
  // the emitter types its payload per event, which a call list cannot express
  const calls = vi.mocked(eventbus.emit).mock.calls as unknown as [
    string,
    unknown,
  ][];
  return calls.find(([name]) => name === event)?.[1];
}

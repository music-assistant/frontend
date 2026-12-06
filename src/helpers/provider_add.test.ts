import { ProviderStage, ProviderType } from "@/plugins/api/interfaces";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { providerConfig } from "../../tests/fixtures/providerConfig";
import { providerManifest } from "../../tests/fixtures/providerManifest";
import {
  getAddableDependents,
  getDependencyHint,
  startAddProvider,
} from "./provider_add";

const { apiMock, eventbusMock, permissionsMock } = vi.hoisted(() => ({
  apiMock: {
    getProviderConfigs: vi.fn(),
    getProviderName: vi.fn(),
    providerManifests: {} as Record<string, unknown>,
  },
  eventbusMock: { emit: vi.fn() },
  permissionsMock: { managesAllSources: vi.fn() },
}));

vi.mock("@/plugins/api", () => ({ api: apiMock }));
vi.mock("@/plugins/eventbus", () => ({ eventbus: eventbusMock }));
vi.mock("@/plugins/i18n", () => ({
  $t: (key: string, args?: unknown[]) =>
    args?.length ? `${key}:${args.join(",")}` : key,
}));
vi.mock("@/helpers/provider_permissions", () => permissionsMock);

const connect = providerManifest({
  domain: "spotify_connect",
  name: "Spotify Connect",
  type: ProviderType.PLUGIN,
  depends_on: "spotify",
});

beforeEach(() => {
  vi.clearAllMocks();
  apiMock.getProviderConfigs.mockResolvedValue([]);
  apiMock.getProviderName.mockReturnValue("Spotify");
  apiMock.providerManifests = {};
  permissionsMock.managesAllSources.mockReturnValue(true);
});

describe("startAddProvider", () => {
  it("opens the setup flow of the provider", async () => {
    const onStart = vi.fn();

    await startAddProvider(providerManifest({ domain: "sonos" }), onStart);

    expect(onStart).toHaveBeenCalledOnce();
    expect(apiMock.getProviderConfigs).not.toHaveBeenCalled();
    expect(eventbusMock.emit.mock.calls).toEqual([
      ["setupFlowDialog", { kind: "provider", domain: "sonos" }],
    ]);
  });

  it("tells when the setup flow of the provider ends", async () => {
    const onFlowEnded = vi.fn();

    await startAddProvider(
      providerManifest({ domain: "sonos" }),
      undefined,
      onFlowEnded,
    );

    expect(eventbusMock.emit).toHaveBeenCalledExactlyOnceWith(
      "setupFlowDialog",
      { kind: "provider", domain: "sonos", onFlowEnded },
    );
  });

  // whether it runs does not matter: the server only asks for an enabled config
  it("opens the setup flow once the provider it depends on is set up", async () => {
    apiMock.getProviderConfigs.mockResolvedValue([
      providerConfig({ domain: "spotify", enabled: false }),
      providerConfig({ domain: "spotify", instance_id: "spotify--2" }),
    ]);

    await startAddProvider(connect);

    expect(apiMock.getProviderConfigs).toHaveBeenCalledExactlyOnceWith(
      undefined,
      "spotify",
    );
    expect(eventbusMock.emit.mock.calls).toEqual([
      ["setupFlowDialog", { kind: "provider", domain: "spotify_connect" }],
    ]);
  });

  it.each([
    ["is not set up", []],
    [
      "is only set up disabled",
      [providerConfig({ domain: "spotify", enabled: false })],
    ],
  ])(
    "sets up the provider it depends on first while that one %s",
    async (_case, configs) => {
      apiMock.getProviderConfigs.mockResolvedValue(configs);
      const onStart = vi.fn();
      const onFlowEnded = vi.fn();

      await startAddProvider(connect, onStart, onFlowEnded);

      expect(onStart).toHaveBeenCalledOnce();
      // the callback belongs to the flow of the provider itself, which follows
      expect(eventbusMock.emit.mock.calls).toStrictEqual([
        [
          "setupFlowDialog",
          {
            kind: "provider",
            domain: "spotify",
            continueWith: { domain: "spotify_connect", onFlowEnded },
          },
        ],
      ]);
    },
  );

  it("opens nothing when the configs cannot be read", async () => {
    apiMock.getProviderConfigs.mockRejectedValue(new Error("offline"));
    const onStart = vi.fn();

    await startAddProvider(connect, onStart);

    expect(onStart).not.toHaveBeenCalled();
    expect(eventbusMock.emit).not.toHaveBeenCalled();
  });
});

describe("getAddableDependents", () => {
  const plex = providerManifest({ domain: "plex", name: "Plex" });
  const plexConnect = providerManifest({
    domain: "plex_connect",
    name: "Plex Connect",
    type: ProviderType.PLUGIN,
    depends_on: "plex",
    multi_instance: true,
  });
  const plexScrobble = providerManifest({
    domain: "plex_scrobble",
    name: "Plex Scrobble",
    type: ProviderType.PLUGIN,
    depends_on: "plex",
  });
  const plexLyrics = providerManifest({
    domain: "plex_lyrics",
    name: "Plex Lyrics",
    type: ProviderType.METADATA,
    depends_on: "plex",
  });
  const plexRetired = providerManifest({
    domain: "plex_retired",
    name: "Plex Retired",
    type: ProviderType.PLUGIN,
    depends_on: "plex",
    stage: ProviderStage.DEPRECATED,
  });

  beforeEach(() => {
    apiMock.providerManifests = {
      plex,
      plex_scrobble: plexScrobble,
      plex_connect: plexConnect,
      plex_lyrics: plexLyrics,
      plex_retired: plexRetired,
    };
  });

  it("lists the ones not set up yet and the ones that allow several, by name", async () => {
    apiMock.getProviderConfigs.mockResolvedValue([
      providerConfig({ domain: "plex" }),
      providerConfig({ domain: "plex_connect", type: ProviderType.PLUGIN }),
      // set up but disabled is still set up
      providerConfig({
        domain: "plex_lyrics",
        type: ProviderType.METADATA,
        enabled: false,
      }),
    ]);

    expect(await getAddableDependents("plex")).toEqual([
      plexConnect,
      plexScrobble,
    ]);
  });

  it("lists none to a user who does not manage every provider", async () => {
    permissionsMock.managesAllSources.mockReturnValue(false);

    expect(await getAddableDependents("plex")).toEqual([]);
    expect(apiMock.getProviderConfigs).not.toHaveBeenCalled();
  });

  it("asks nothing for a provider nothing depends on", async () => {
    expect(await getAddableDependents("plex_connect")).toEqual([]);
    expect(apiMock.getProviderConfigs).not.toHaveBeenCalled();
  });
});

describe("getDependencyHint", () => {
  it("names the provider it depends on", () => {
    expect(getDependencyHint(connect)).toBe("settings.provider_needs:Spotify");
    expect(apiMock.getProviderName).toHaveBeenCalledWith("spotify");
  });

  it("says nothing for a provider that depends on none", () => {
    expect(getDependencyHint(providerManifest({ domain: "sonos" }))).toBe("");
  });
});

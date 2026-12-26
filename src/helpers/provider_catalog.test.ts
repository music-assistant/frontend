import {
  CommunityProviderState,
  ProviderOffering,
  type ProviderConfig,
  type ProviderManifest,
  ProviderStage,
  ProviderTier,
  ProviderType,
} from "@/plugins/api/interfaces";
import { describe, expect, it } from "vitest";
import { communityProvider } from "../../tests/fixtures/communityProvider";
import { providerConfig } from "../../tests/fixtures/providerConfig";
import { providerManifest } from "../../tests/fixtures/providerManifest";
import {
  buildCatalogEntries,
  catalogEntriesOfType,
  countCatalogTypes,
  CATALOG_DISCOVER_TAB,
  CATALOG_INSTALLED_TAB,
  type CatalogEntry,
  filterCatalogEntries,
  getCatalogDetailRoute,
  getCatalogInstalledRoute,
  getCatalogLabel,
  getCatalogRoute,
  getCatalogTab,
  getCatalogTabQuery,
  getEntryMaintainers,
  getInstanceSettingsRoute,
  getManageRoute,
  getManifestCatalogType,
  getMaintainerProfileUrl,
  groupInstalledProviders,
  isOfferable,
  MEMBER_ADD_RESTRICTIONS,
  needsInstall,
  sortPopularFirst,
} from "./provider_catalog";

// a cross-section of what a server ships: every type, single and multi
// instance, self-service or not, builtin, retired and a core module
const MANIFESTS: ProviderManifest[] = [
  manifest("spotify", "Spotify", ProviderType.MUSIC, { multi_instance: true }),
  manifest("tidal", "Tidal", ProviderType.MUSIC, { multi_instance: true }),
  manifest("filesystem_local", "Local disk", ProviderType.MUSIC, {
    multi_instance: true,
    self_service: false,
  }),
  manifest("soundcloud", "SoundCloud", ProviderType.MUSIC, {
    stage: ProviderStage.BETA,
  }),
  manifest("builtin_player", "Built-in player", ProviderType.PLAYER, {
    builtin: true,
  }),
  manifest("sonos", "Sonos", ProviderType.PLAYER),
  manifest("chromecast", "Chromecast", ProviderType.PLAYER),
  manifest("airplay", "AirPlay", ProviderType.PLAYER),
  manifest("local_audio", "Local Audio Out", ProviderType.PLAYER, {
    stage: ProviderStage.DEPRECATED,
  }),
  manifest("fanarttv", "fanart.tv", ProviderType.METADATA),
  manifest("spotify_connect", "Spotify Connect", ProviderType.PLUGIN, {
    multi_instance: true,
    depends_on: "spotify",
    provides: [ProviderOffering.AUDIO_SOURCE],
  }),
  manifest("airplay_receiver", "AirPlay Receiver", ProviderType.PLUGIN, {
    stage: ProviderStage.ALPHA,
    provides: [ProviderOffering.AUDIO_SOURCE],
  }),
  manifest("party", "Party", ProviderType.PLUGIN),
  manifest("cast", "Cast", "core" as ProviderType),
  manifest("essentia", "Essentia", ProviderType.AUDIO_ANALYSIS),
];

// what a server sends whose manifests say they provide nothing
const MANIFESTS_PROVIDING_NOTHING = MANIFESTS.map((item) => ({
  ...item,
  provides: [],
}));

const CONFIGS: ProviderConfig[] = [
  providerConfig({ domain: "spotify", instance_id: "spotify--a" }),
  providerConfig({
    domain: "chromecast",
    type: ProviderType.PLAYER,
    instance_id: "chromecast--a",
  }),
  providerConfig({
    domain: "party",
    type: ProviderType.PLUGIN,
    instance_id: "party--a",
  }),
];

describe("what can be added", () => {
  // as the server lists them
  const POPULAR = [
    "spotify",
    "tidal",
    "qobuz",
    "filesystem_local",
    "sonos",
    "chromecast",
    "airplay",
    "spotify_connect",
    "airplay_receiver",
  ];

  // the list the add dialog shows: what may be added, popular first
  const addable = (types: ProviderType[] = [], restrictions = {}) =>
    names(
      filterCatalogEntries(
        sortPopularFirst(
          buildCatalogEntries(MANIFESTS, CONFIGS, restrictions).filter(
            (entry) => entry.canAdd,
          ),
          POPULAR,
        ),
        { types },
      ),
    );

  it("offers an admin everything but builtin, retired, core and configured single-instance providers", () => {
    expect(addable()).toEqual([
      "Spotify",
      "Tidal",
      "Local disk",
      "Sonos",
      "AirPlay",
      "Spotify Connect",
      "AirPlay Receiver",
      "Essentia",
      "fanart.tv",
      "SoundCloud",
    ]);
  });

  it.each([
    [ProviderType.MUSIC, ["Spotify", "Tidal", "Local disk", "SoundCloud"]],
    [ProviderType.PLAYER, ["Sonos", "AirPlay"]],
    [ProviderType.METADATA, ["fanart.tv"]],
    [ProviderType.PLUGIN, ["Spotify Connect", "AirPlay Receiver"]],
    [ProviderType.AUDIO_ANALYSIS, ["Essentia"]],
  ])("offers an admin per type %s", (type, expected) => {
    expect(addable([type])).toEqual(expected);
  });

  it("offers a member only music sources that allow another account and that it may set up", () => {
    expect(addable([], MEMBER_ADD_RESTRICTIONS)).toEqual(["Spotify", "Tidal"]);
  });

  // the cases the add dialog is tested with
  it("puts the app receivers first without hiding other plugins", () => {
    expect(
      names(
        sortPopularFirst(
          buildCatalogEntries(MANIFESTS, [], {
            types: [ProviderType.PLUGIN],
          }),
          POPULAR,
        ),
      ),
    ).toEqual(["Spotify Connect", "AirPlay Receiver", "Party"]);
  });

  it("never offers a deprecated provider", () => {
    expect(isOfferable(manifestOf("local_audio"))).toBe(false);
  });

  it("offers only multi-instance providers when restricted", () => {
    expect(
      isOfferable(manifest("smb", "SMB", ProviderType.MUSIC), {
        multiInstanceOnly: true,
      }),
    ).toBe(false);
  });

  it("offers only providers that members may set up when restricted", () => {
    expect(
      isOfferable(manifestOf("filesystem_local"), { selfServiceOnly: true }),
    ).toBe(false);
    expect(isOfferable(manifestOf("spotify"), { selfServiceOnly: true })).toBe(
      true,
    );
  });

  it("offers only the plugins that let an app play to Music Assistant when restricted", () => {
    const restrictions = { audioSourceOnly: true };
    expect(addable([], restrictions)).toEqual([
      "Spotify Connect",
      "AirPlay Receiver",
    ]);
    // a player provider names it for the line-ins of its devices
    expect(
      isOfferable(
        manifest("sendspin", "Sendspin", ProviderType.PLAYER, {
          provides: [ProviderOffering.AUDIO_SOURCE],
        }),
        restrictions,
      ),
    ).toBe(false);
  });

  it("offers only the plugins that bring AI or speech when restricted", () => {
    const restrictions = { aiServiceOnly: true };
    for (const offering of [ProviderOffering.AI, ProviderOffering.TTS]) {
      expect(
        isOfferable(
          manifest("openai", "OpenAI", ProviderType.PLUGIN, {
            provides: [offering],
          }),
          restrictions,
        ),
      ).toBe(true);
    }
    // the other plugins bring neither
    expect(addable([], restrictions)).toEqual([]);
    // a provider of another type that says so is no AI service
    expect(
      isOfferable(
        manifest("ai_music", "AI Music", ProviderType.MUSIC, {
          provides: [ProviderOffering.AI],
        }),
        restrictions,
      ),
    ).toBe(false);
  });

  it("does not offer a type the catalog has no tab for", () => {
    expect(isOfferable(manifestOf("cast"))).toBe(false);
  });

  describe("of the sign-in methods", () => {
    const oidc = manifest("oidc", "OpenID Connect", ProviderType.AUTH, {
      multi_instance: true,
    });
    const hassAuth = manifest(
      "hass_auth",
      "Home Assistant",
      ProviderType.AUTH,
      { builtin: true, depends_on: "hass" },
    );
    const manifests = [...MANIFESTS, oidc, hassAuth];

    it("offers none in the Marketplace", () => {
      const entries = buildCatalogEntries(manifests, CONFIGS);

      expect(names(entries)).not.toContain("OpenID Connect");
      expect(countCatalogTypes(entries).map(({ type }) => type.type)).toEqual([
        ProviderType.MUSIC,
        ProviderType.PLAYER,
        ProviderType.METADATA,
        ProviderType.PLUGIN,
        ProviderType.AUDIO_ANALYSIS,
      ]);
      expect(
        groupInstalledProviders(
          [providerConfig({ domain: "oidc", type: ProviderType.AUTH })],
          { oidc },
          true,
          (config) => config.domain,
        ),
      ).toEqual([]);
    });

    it("offers none from the community catalog in the Marketplace", () => {
      expect(
        buildCatalogEntries([], [], {}, undefined, [
          communityProvider("oidc", {
            state: CommunityProviderState.AVAILABLE,
            manifest: oidc,
          }),
        ]),
      ).toEqual([]);
    });

    it("offers those that do not ship with the server when asked for", () => {
      expect(
        names(
          buildCatalogEntries(manifests, CONFIGS, {
            types: [ProviderType.AUTH],
          }),
        ),
      ).toEqual(["OpenID Connect"]);
    });

    it("offers a member none", () => {
      expect(isOfferable(oidc, MEMBER_ADD_RESTRICTIONS)).toBe(false);
    });
  });
});

describe("buildCatalogEntries", () => {
  const entries = buildCatalogEntries(MANIFESTS, CONFIGS);

  it("lists what is set up, alphabetically", () => {
    expect(names(entries)).toEqual([
      "AirPlay",
      "AirPlay Receiver",
      "Chromecast",
      "Essentia",
      "fanart.tv",
      "Local disk",
      "Party",
      "Sonos",
      "SoundCloud",
      "Spotify",
      "Spotify Connect",
      "Tidal",
    ]);
  });

  it("keeps a single-instance provider that is set up, without Add", () => {
    const chromecast = entry(entries, "chromecast");
    expect(chromecast.instances.map((x) => x.instance_id)).toEqual([
      "chromecast--a",
    ]);
    expect(chromecast.canAdd).toBe(false);
  });

  it("keeps Add for a provider that allows another instance", () => {
    const spotify = entry(entries, "spotify");
    expect(spotify.instances).toHaveLength(1);
    expect(spotify.canAdd).toBe(true);
  });

  it("offers Add for what is not set up", () => {
    expect(entry(entries, "sonos")).toMatchObject({
      instances: [],
      canAdd: true,
    });
  });

  it("only counts the instances the user manages as set up", () => {
    const managed = buildCatalogEntries(
      MANIFESTS,
      CONFIGS,
      {},
      (config) => config.instance_id !== "spotify--a",
    );
    expect(entry(managed, "spotify")).toMatchObject({
      instances: [],
      canAdd: true,
    });
  });

  it("keeps a single-instance provider without Add when someone else set it up", () => {
    const managed = buildCatalogEntries(MANIFESTS, CONFIGS, {}, () => false);
    expect(entry(managed, "chromecast")).toMatchObject({
      instances: [],
      canAdd: false,
    });
  });
});

describe("buildCatalogEntries with the community catalog", () => {
  // installed and running: the server lists its manifest among its own
  const installedManifest = manifest("radio", "Radio", ProviderType.MUSIC, {
    tier: ProviderTier.COMMUNITY,
    multi_instance: true,
  });
  const community = [
    communityProvider("radio", {
      state: CommunityProviderState.INSTALLED,
      manifest: installedManifest,
    }),
    communityProvider("lyrics", {
      manifest: manifest("lyrics", "Lyrics", ProviderType.METADATA),
    }),
    communityProvider("dj", {
      manifest: manifest("dj", "DJ", ProviderType.PLUGIN, {
        self_service: false,
      }),
    }),
    // withdrawn, still running: the server lists its manifest
    communityProvider("old", {
      state: CommunityProviderState.WITHDRAWN,
      manifest: manifest("old", "Old", ProviderType.MUSIC, {
        multi_instance: true,
      }),
    }),
    // blocked: the server no longer lists its manifest
    communityProvider("bad", {
      state: CommunityProviderState.BLOCKED,
      manifest: manifest("bad", "Bad", ProviderType.MUSIC),
    }),
  ];
  const manifests = [
    ...MANIFESTS,
    installedManifest,
    manifest("old", "Old", ProviderType.MUSIC, { multi_instance: true }),
  ];
  const entries = buildCatalogEntries(manifests, [], {}, undefined, community);

  it("adds what it offers to install, alphabetically among the rest", () => {
    expect(names(entries)).toEqual([
      "AirPlay",
      "AirPlay Receiver",
      "Chromecast",
      "DJ",
      "Essentia",
      "fanart.tv",
      "Local disk",
      "Lyrics",
      "Old",
      "Party",
      "Radio",
      "Sonos",
      "SoundCloud",
      "Spotify",
      "Spotify Connect",
      "Tidal",
    ]);
    expect(entry(entries, "lyrics")).toMatchObject({
      instances: [],
      canAdd: true,
      community: community[1],
    });
  });

  it("keeps one that is installed as the server lists it, with what the catalog says", () => {
    expect(entry(entries, "radio")).toMatchObject({
      manifest: installedManifest,
      community: community[0],
    });
  });

  it("leaves out what it blocked", () => {
    expect(entries.find((item) => item.manifest.domain === "bad")).toBe(
      undefined,
    );
  });

  it("keeps one it withdrew, so another one can be added", () => {
    const configs = [providerConfig({ domain: "old" })];

    const listed = entry(
      buildCatalogEntries(manifests, configs, {}, undefined, community),
      "old",
    );

    expect(listed).toMatchObject({ instances: configs, canAdd: true });
    expect(needsInstall(listed)).toBe(false);
  });

  it("shows one it withdrew that allows a single one as set up", () => {
    const configs = [providerConfig({ domain: "old" })];
    const single = manifest("old", "Old", ProviderType.MUSIC);

    expect(
      entry(
        buildCatalogEntries([...MANIFESTS, single], configs, {}, undefined, [
          communityProvider("old", {
            state: CommunityProviderState.WITHDRAWN,
            manifest: single,
          }),
        ]),
        "old",
      ),
    ).toMatchObject({ instances: configs, canAdd: false });
  });

  it("applies the restrictions to what it offers", () => {
    expect(
      names(
        buildCatalogEntries(
          manifests,
          [],
          MEMBER_ADD_RESTRICTIONS,
          undefined,
          community,
        ),
      ),
    ).not.toContain("DJ");
  });

  it("installs only what is not installed yet", () => {
    expect(needsInstall(entry(entries, "lyrics"))).toBe(true);
    expect(needsInstall(entry(entries, "radio"))).toBe(false);
    expect(needsInstall(entry(entries, "spotify"))).toBe(false);
  });

  it("keeps one just installed on the manifest the catalog gave until the server lists its own", () => {
    const configs = [providerConfig({ domain: "radio" })];

    const listed = entry(
      buildCatalogEntries(MANIFESTS, configs, {}, undefined, community),
      "radio",
    );

    expect(listed).toMatchObject({
      manifest: installedManifest,
      instances: configs,
      canAdd: true,
      community: community[0],
    });
    expect(needsInstall(listed)).toBe(false);
  });

  it("keeps one on offer whose manifest the server lists already", () => {
    const offered = communityProvider("radio", { manifest: installedManifest });

    const listed = entry(
      buildCatalogEntries(manifests, [], {}, undefined, [offered]),
      "radio",
    );

    expect(listed).toMatchObject({
      manifest: installedManifest,
      community: offered,
    });
  });

  it.each([CommunityProviderState.BLOCKED, CommunityProviderState.UNAVAILABLE])(
    "leaves out one that is %s, whether or not the server lists its manifest",
    (state) => {
      const provider = communityProvider("radio", {
        state,
        manifest: installedManifest,
      });

      for (const known of [MANIFESTS, manifests]) {
        expect(
          buildCatalogEntries(known, [], {}, undefined, [provider]).find(
            (item) => item.manifest.domain === "radio",
          ),
        ).toBe(undefined);
      }
    },
  );
});

describe("getEntryMaintainers", () => {
  it("names the maintainers the community catalog gives, else the codeowners", () => {
    const radio = manifest("radio", "Radio", ProviderType.MUSIC, {
      codeowners: ["@john"],
    });

    expect(
      getEntryMaintainers({
        manifest: radio,
        instances: [],
        canAdd: true,
        community: communityProvider("radio", { maintainers: ["jane"] }),
      }),
    ).toEqual(["@jane"]);
    expect(
      getEntryMaintainers({
        manifest: radio,
        instances: [],
        canAdd: true,
        community: communityProvider("radio", { maintainers: [] }),
      }),
    ).toEqual(["@john"]);
    expect(
      getEntryMaintainers({ manifest: radio, instances: [], canAdd: true }),
    ).toEqual(["@john"]);
  });
});

describe("filterCatalogEntries", () => {
  const entries = buildCatalogEntries(MANIFESTS, []);

  it("searches the name and the description, ignoring case and spaces", () => {
    expect(
      names(filterCatalogEntries(entries, { query: "  RECEIVER " })),
    ).toEqual(["AirPlay Receiver"]);
    expect(names(filterCatalogEntries(entries, { query: "speakers" }))).toEqual(
      ["Sonos"],
    );
  });

  it("narrows to the stages picked", () => {
    expect(
      names(
        filterCatalogEntries(entries, {
          stages: [ProviderStage.ALPHA, ProviderStage.BETA],
        }),
      ),
    ).toEqual(["AirPlay Receiver", "SoundCloud"]);
  });

  it("combines search, types and stages", () => {
    expect(
      names(
        filterCatalogEntries(entries, {
          query: "air",
          types: [ProviderType.PLAYER],
          stages: [ProviderStage.STABLE],
        }),
      ),
    ).toEqual(["AirPlay"]);
  });

  it("narrows to the sources offering the label picked, by their manifest", () => {
    const withOfferings = buildCatalogEntries(
      MANIFESTS_PROVIDING_NOTHING.map((item) =>
        item.domain === "tidal"
          ? { ...item, provides: [ProviderOffering.PODCAST] }
          : item.domain === "airplay_receiver"
            ? { ...item, provides: [ProviderOffering.AUDIO_SOURCE] }
            : item,
      ),
      [],
    );

    expect(
      names(filterCatalogEntries(withOfferings, { label: "podcasts" })),
    ).toEqual(["Tidal"]);
    expect(
      names(filterCatalogEntries(withOfferings, { label: "live" })),
    ).toEqual(["AirPlay Receiver"]);
    // a label combines with the search
    expect(
      names(
        filterCatalogEntries(withOfferings, {
          query: "spotify",
          label: "live",
        }),
      ),
    ).toEqual([]);
    expect(filterCatalogEntries(withOfferings, { label: null })).toEqual(
      withOfferings,
    );
  });

  it("matches everything without criteria", () => {
    expect(filterCatalogEntries(entries, {})).toEqual(entries);
  });
});

describe("countCatalogTypes", () => {
  it("counts the entries per type, in tab order, leaving out a type without any", () => {
    const counts = countCatalogTypes(
      buildCatalogEntries(MANIFESTS_PROVIDING_NOTHING, CONFIGS),
    );

    expect(counts.map(({ type, count }) => [type.type, count])).toEqual([
      [ProviderType.MUSIC, 4],
      [ProviderType.PLAYER, 3],
      [ProviderType.METADATA, 1],
      [ProviderType.PLUGIN, 3],
      [ProviderType.AUDIO_ANALYSIS, 1],
    ]);
    expect(
      countCatalogTypes(
        buildCatalogEntries(MANIFESTS, [], { types: [ProviderType.MUSIC] }),
      ).map(({ type }) => type.type),
    ).toEqual([ProviderType.MUSIC]);
  });
});

describe("the audio sources", () => {
  // the plugins through which apps play to Music Assistant say so in their manifest
  const AUDIO_SOURCE_MANIFESTS = MANIFESTS.map((item) =>
    ["spotify_connect", "airplay_receiver"].includes(item.domain)
      ? { ...item, provides: [ProviderOffering.AUDIO_SOURCE] }
      : item,
  );

  it("are listed with the music sources, away from the plugins", () => {
    const entries = buildCatalogEntries(AUDIO_SOURCE_MANIFESTS, CONFIGS);

    expect(
      countCatalogTypes(entries).map(({ type, count }) => [type.type, count]),
    ).toEqual([
      [ProviderType.MUSIC, 6],
      [ProviderType.PLAYER, 3],
      [ProviderType.METADATA, 1],
      [ProviderType.PLUGIN, 1],
      [ProviderType.AUDIO_ANALYSIS, 1],
    ]);
    expect(names(catalogEntriesOfType(entries, ProviderType.MUSIC))).toEqual([
      "AirPlay Receiver",
      "Local disk",
      "SoundCloud",
      "Spotify",
      "Spotify Connect",
      "Tidal",
    ]);
    expect(names(catalogEntriesOfType(entries, ProviderType.PLUGIN))).toEqual([
      "Party",
    ]);
  });

  it("are named as music sources on their cards", () => {
    const airplay = AUDIO_SOURCE_MANIFESTS.find(
      (item) => item.domain === "airplay_receiver",
    )!;

    expect(getManifestCatalogType(airplay)?.itemLabel).toBe(
      "settings.catalog.type.music",
    );
  });

  it("stay with the player support for a player provider offering audio sources", () => {
    // the Sendspin player provider declares audio sources for its line-ins
    const sendspin = manifest("sendspin", "Sendspin", ProviderType.PLAYER, {
      provides: [ProviderOffering.AUDIO_SOURCE],
    });

    expect(getManifestCatalogType(sendspin)?.type).toBe(ProviderType.PLAYER);
  });

  it("are not offered to a member, who may only add music services", () => {
    expect(
      names(
        buildCatalogEntries(
          AUDIO_SOURCE_MANIFESTS,
          [],
          MEMBER_ADD_RESTRICTIONS,
        ),
      ),
    ).not.toContain("AirPlay Receiver");
  });

  it("stay plugins when their manifests provide nothing", () => {
    expect(
      names(
        catalogEntriesOfType(
          buildCatalogEntries(MANIFESTS_PROVIDING_NOTHING, CONFIGS),
          ProviderType.PLUGIN,
        ),
      ),
    ).toEqual(["AirPlay Receiver", "Party", "Spotify Connect"]);
  });

  it("are managed on Music when there are several", () => {
    const configs = ["a", "b"].map((id) =>
      providerConfig({
        domain: "spotify_connect",
        type: ProviderType.PLUGIN,
        instance_id: `spotify_connect--${id}`,
      }),
    );

    expect(
      getManageRoute(
        entry(
          buildCatalogEntries(AUDIO_SOURCE_MANIFESTS, configs),
          "spotify_connect",
        ),
      ),
    ).toEqual({ name: "musicsettings" });
  });

  it("are grouped with the music sources among what is set up", () => {
    const manifests = Object.fromEntries(
      AUDIO_SOURCE_MANIFESTS.map((item) => [item.domain, item]),
    );
    const configs = [
      ...CONFIGS,
      providerConfig({
        domain: "airplay_receiver",
        type: ProviderType.PLUGIN,
        instance_id: "airplay_receiver",
        name: "AirPlay Receiver",
      }),
    ];

    expect(
      groupInstalledProviders(
        configs,
        manifests,
        true,
        (config) => config.name ?? config.domain,
      ).map((group) => [group.type.type, group.items.map(({ name }) => name)]),
    ).toEqual([
      [ProviderType.MUSIC, ["AirPlay Receiver", "spotify"]],
      [ProviderType.PLAYER, ["chromecast"]],
      [ProviderType.PLUGIN, ["party"]],
    ]);
  });
});

describe("getManageRoute", () => {
  it("leads to the settings of the one instance", () => {
    expect(
      getManageRoute(entry(buildCatalogEntries(MANIFESTS, CONFIGS), "spotify")),
    ).toEqual({ name: "editprovider", params: { instanceId: "spotify--a" } });
  });

  it("leads to the settings page of the type for several instances", () => {
    const configs = [
      ...CONFIGS,
      providerConfig({ domain: "spotify", instance_id: "spotify--b" }),
    ];
    expect(
      getManageRoute(entry(buildCatalogEntries(MANIFESTS, configs), "spotify")),
    ).toEqual({ name: "musicsettings" });
  });

  it("leads to the settings page of a provider that has one of its own", () => {
    const manifests = [
      ...MANIFESTS,
      manifest("hass", "Home Assistant", ProviderType.PLUGIN),
    ];
    const configs = [
      providerConfig({
        domain: "hass",
        type: ProviderType.PLUGIN,
        instance_id: "hass",
      }),
    ];
    expect(
      getManageRoute(entry(buildCatalogEntries(manifests, configs), "hass")),
    ).toEqual({ name: "homeassistantsettings" });
  });
});

describe("getInstanceSettingsRoute", () => {
  it("leads to the settings of the instance", () => {
    expect(getInstanceSettingsRoute(CONFIGS[2])).toEqual({
      name: "editprovider",
      params: { instanceId: "party--a" },
    });
  });

  it("leads to the settings page of a provider that has one of its own", () => {
    expect(
      getInstanceSettingsRoute(
        providerConfig({
          domain: "hass",
          type: ProviderType.PLUGIN,
          instance_id: "hass",
        }),
      ),
    ).toEqual({ name: "homeassistantsettings" });
  });
});

describe("catalog tabs", () => {
  const types = [ProviderType.MUSIC, ProviderType.PLAYER] as const;

  it.each([
    [{}, CATALOG_DISCOVER_TAB],
    [{ types: "player" }, ProviderType.PLAYER],
    [{ types: "player,music" }, ProviderType.PLAYER],
    [{ types: "plugin" }, CATALOG_DISCOVER_TAB],
    [{ types: "bogus" }, CATALOG_DISCOVER_TAB],
    [{ view: "installed", types: "music" }, CATALOG_INSTALLED_TAB],
  ])("opens %o on the %s tab", (query, tab) => {
    expect(getCatalogTab(query, types)).toBe(tab);
  });

  it.each([
    [CATALOG_DISCOVER_TAB, {}],
    [CATALOG_INSTALLED_TAB, { view: "installed" }],
    [ProviderType.METADATA, { types: "metadata" }],
  ] as const)("keeps the %s tab in the query", (tab, query) => {
    expect(getCatalogTabQuery(tab)).toEqual(query);
    // the query read back opens the same tab
    expect(getCatalogTab(query, [ProviderType.METADATA])).toBe(tab);
  });

  it("opens the Catalog on the type of a settings page", () => {
    expect(getCatalogRoute("player")).toEqual({
      name: "catalog",
      query: { types: "player" },
    });
  });

  it("opens the Catalog on everything for a page without a known type", () => {
    expect(getCatalogRoute(undefined)).toEqual({ name: "catalog", query: {} });
    expect(getCatalogRoute("core")).toEqual({ name: "catalog", query: {} });
  });

  it("opens the tab of a type with a label picked", () => {
    expect(getCatalogRoute("plugin", "ai")).toEqual({
      name: "catalog",
      query: { types: "plugin", label: "ai" },
    });
  });

  it("picks no label for a page without a known type", () => {
    expect(getCatalogRoute("core", "ai")).toEqual({
      name: "catalog",
      query: {},
    });
  });

  it.each([
    [{}, null],
    [{ types: "plugin", label: "tts" }, "tts"],
    [{ types: "music", label: "podcasts" }, "podcasts"],
    [{ label: "bogus" }, null],
    [{ label: ["ai", "tts"] }, null],
  ])("picks from %o the label %s", (query, label) => {
    expect(getCatalogLabel(query)).toBe(label);
  });
});

describe("groupInstalledProviders", () => {
  const configs = [
    providerConfig({ domain: "tidal", instance_id: "tidal--a" }),
    providerConfig({
      domain: "builtin_player",
      type: ProviderType.PLAYER,
      instance_id: "builtin_player",
    }),
    ...CONFIGS,
    providerConfig({
      domain: "spotify",
      instance_id: "spotify--b",
      name: "Another Spotify",
    }),
  ];
  const manifests = Object.fromEntries(MANIFESTS.map((m) => [m.domain, m]));
  const getName = (config: ProviderConfig) =>
    config.name || manifests[config.domain].name;

  it("groups per type in tab order, by name within a type", () => {
    const groups = groupInstalledProviders(configs, manifests, true, getName);
    expect(
      groups.map((group) => [
        group.type.type,
        group.items.map((item) => item.name),
      ]),
    ).toEqual([
      [ProviderType.MUSIC, ["Another Spotify", "Spotify", "Tidal"]],
      [ProviderType.PLAYER, ["Built-in player", "Chromecast"]],
      [ProviderType.PLUGIN, ["Party"]],
    ]);
  });

  it("leaves out the providers that ship with the server when asked", () => {
    const groups = groupInstalledProviders(configs, manifests, false, getName);
    expect(groups[1].items.map((item) => item.name)).toEqual(["Chromecast"]);
  });

  it("marks which instances the user manages", () => {
    const groups = groupInstalledProviders(
      configs,
      manifests,
      true,
      getName,
      (config) => config.instance_id !== "spotify--b",
    );
    expect(groups[0].items.map((item) => [item.name, item.manageable])).toEqual(
      [
        ["Another Spotify", false],
        ["Spotify", true],
        ["Tidal", true],
      ],
    );
  });

  it("has no groups when nothing is set up", () => {
    expect(groupInstalledProviders([], manifests, true, getName)).toEqual([]);
  });
});

describe("getCatalogInstalledRoute", () => {
  it("opens the Installed view of the Catalog", () => {
    expect(getCatalogInstalledRoute()).toEqual({
      name: "catalog",
      query: { view: "installed" },
    });
  });
});

describe("getCatalogDetailRoute", () => {
  it("opens the Catalog with the details of an entry", () => {
    expect(getCatalogDetailRoute("radio")).toEqual({
      name: "catalog",
      query: { detail: "radio" },
    });
  });
});

describe("getMaintainerProfileUrl", () => {
  it("links a handle to its GitHub profile", () => {
    expect(getMaintainerProfileUrl("@jane")).toBe("https://github.com/jane");
  });
});

function manifest(
  domain: string,
  name: string,
  type: ProviderType,
  overrides: Partial<ProviderManifest> = {},
): ProviderManifest {
  return providerManifest({
    domain,
    name,
    type,
    description: domain === "sonos" ? "Play on your Sonos speakers" : "",
    ...overrides,
  });
}

function manifestOf(domain: string): ProviderManifest {
  const found = MANIFESTS.find((item) => item.domain === domain);
  if (!found) throw new Error(`no manifest for ${domain}`);
  return found;
}

function names(entries: CatalogEntry[]): string[] {
  return entries.map((item) => item.manifest.name);
}

function entry(entries: CatalogEntry[], domain: string): CatalogEntry {
  const found = entries.find((item) => item.manifest.domain === domain);
  if (!found) throw new Error(`no entry for ${domain}`);
  return found;
}

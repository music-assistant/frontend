import {
  ProviderOffering,
  type ProviderInstance,
  ProviderStage,
  ProviderStatus,
  ProviderTier,
  ProviderType,
} from "@/plugins/api/interfaces";
import { describe, expect, it } from "vitest";
import { providerConfig } from "../../tests/fixtures/providerConfig";
import { providerManifest } from "../../tests/fixtures/providerManifest";
import {
  canReconfigureProvider,
  getProviderDocumentationUrl,
  getProviderHelpUrl,
  getProviderMaintainers,
  getProviderStageTranslationKey,
  getProviderStatusTranslationKey,
  getProviderSupportIssuesUrl,
  isAIServicePlugin,
  isAudioSourcePlugin,
  isBuiltinProvider,
  isCommunityProvider,
  isProviderErrorStatus,
  providerDisplayName,
  providerRequiresReconfiguration,
  shouldShowStageBadge,
} from "./provider_config";

describe("provider configuration state", () => {
  it.each([
    [ProviderStatus.LOADED, true, true, true],
    [ProviderStatus.ERROR, true, true, true],
    [ProviderStatus.INCOMPATIBLE, true, true, false],
    [ProviderStatus.LOADED, true, false, false],
    [ProviderStatus.LOADED, false, true, false],
    [ProviderStatus.LOADED, undefined, true, false],
  ])(
    "identifies reconfiguration support for status %s, setup flow %s, enabled %s",
    (status, hasSetupFlow, enabled, expected) => {
      expect(canReconfigureProvider(status, hasSetupFlow, enabled)).toBe(
        expected,
      );
    },
  );

  it.each([
    [ProviderStatus.AUTH_REQUIRED, true, true, true],
    [ProviderStatus.AUTH_REQUIRED, true, false, false],
    [ProviderStatus.AUTH_REQUIRED, false, true, false],
    [ProviderStatus.ERROR, true, true, false],
    [ProviderStatus.LOADED, true, true, false],
    [undefined, true, true, false],
  ])(
    "identifies required reconfiguration for status %s, setup flow %s, enabled %s",
    (status, hasSetupFlow, enabled, expected) => {
      expect(
        providerRequiresReconfiguration(status, hasSetupFlow, enabled),
      ).toBe(expected);
    },
  );

  it.each([
    [ProviderStatus.LOADED, "settings.provider_status_loaded"],
    [ProviderStatus.LOADING, "settings.provider_status_loading"],
    [ProviderStatus.DISABLED, "settings.provider_status_disabled"],
    [ProviderStatus.AUTH_REQUIRED, "settings.provider_status_auth_required"],
    [ProviderStatus.INCOMPATIBLE, "settings.provider_status_incompatible"],
    [ProviderStatus.ERROR, "settings.provider_status_error"],
    [ProviderStatus.UNAVAILABLE, "settings.provider_status_unavailable"],
    [undefined, "settings.provider_status_unknown"],
  ])("maps provider status %s to %s", (status, expected) => {
    expect(getProviderStatusTranslationKey(status)).toBe(expected);
  });

  it.each([
    [ProviderStatus.AUTH_REQUIRED, true],
    [ProviderStatus.INCOMPATIBLE, true],
    [ProviderStatus.ERROR, true],
    [ProviderStatus.UNAVAILABLE, true],
    [ProviderStatus.LOADED, false],
    [ProviderStatus.LOADING, false],
    [ProviderStatus.DISABLED, false],
    [null, false],
  ])("tells whether status %s needs attention", (status, expected) => {
    expect(isProviderErrorStatus(status)).toBe(expected);
  });

  it.each([
    [
      ProviderStatus.INCOMPATIBLE,
      ProviderStage.DEPRECATED,
      "settings.provider_status_retired",
    ],
    [
      ProviderStatus.INCOMPATIBLE,
      ProviderStage.STABLE,
      "settings.provider_status_incompatible",
    ],
    [
      ProviderStatus.INCOMPATIBLE,
      undefined,
      "settings.provider_status_incompatible",
    ],
    // only INCOMPATIBLE is ambiguous; a deprecated provider that still loads
    // keeps its own status
    [
      ProviderStatus.LOADED,
      ProviderStage.DEPRECATED,
      "settings.provider_status_loaded",
    ],
    [undefined, ProviderStage.DEPRECATED, "settings.provider_status_unknown"],
  ])("maps status %s at stage %s to %s", (status, stage, expected) => {
    expect(getProviderStatusTranslationKey(status, stage)).toBe(expected);
  });

  it.each([
    [ProviderStage.ALPHA, "settings.stage.options.alpha"],
    [ProviderStage.BETA, "settings.stage.options.beta"],
    [ProviderStage.STABLE, "settings.stage.options.stable"],
    [ProviderStage.EXPERIMENTAL, "settings.stage.options.experimental"],
    [ProviderStage.UNMAINTAINED, "settings.stage.options.unmaintained"],
    [ProviderStage.DEPRECATED, "settings.stage.options.deprecated"],
    [undefined, undefined],
    ["", undefined],
    ["something_new", undefined],
  ])("maps provider stage %s to %s", (stage, expected) => {
    expect(getProviderStageTranslationKey(stage)).toBe(expected);
  });

  it.each([
    [ProviderStage.STABLE, false],
    [ProviderStage.ALPHA, true],
    [ProviderStage.BETA, true],
    [ProviderStage.EXPERIMENTAL, true],
    [ProviderStage.UNMAINTAINED, true],
    [ProviderStage.DEPRECATED, true],
    [undefined, false],
    ["something_new", false],
  ])("badges provider stage %s: %s", (stage, expected) => {
    expect(shouldShowStageBadge(stage)).toBe(expected);
  });

  it.each([
    ["spotify", "spotify"],
    ["spotify_connect", "Spotify Connect"],
    ["ytmusic", "youtube_music"],
  ])("builds a support issues link for %s", (domain, label) => {
    expect(getProviderSupportIssuesUrl(domain)).toBe(
      `https://github.com/music-assistant/support/issues?q=${encodeURIComponent(
        `is:issue state:open label:"${label}"`,
      )}`,
    );
  });
});

describe("the name a provider goes by", () => {
  const config = providerConfig({
    domain: "spotify",
    name: "The kitchen's Spotify",
    default_name: "Spotify (kitchen)",
  });
  const manifest = providerManifest({ domain: "spotify", name: "Spotify" });
  const instance = { name: "Spotify" } as ProviderInstance;

  it("prefers the custom name set on the configuration", () => {
    expect(
      providerDisplayName(
        { ...config },
        { ...instance, name: "Renamed" },
        manifest,
      ),
    ).toBe("The kitchen's Spotify");
  });

  it("falls back on what the running instance calls itself", () => {
    expect(
      providerDisplayName(
        { ...config, name: null },
        { ...instance, name: "Renamed" },
        manifest,
      ),
    ).toBe("Renamed");
  });

  it("falls back on the configured name when nothing is loaded", () => {
    expect(providerDisplayName(config, undefined, manifest)).toBe(
      "The kitchen's Spotify",
    );
  });

  it("falls back past a custom name that was cleared", () => {
    // renaming writes an empty string rather than dropping the key
    expect(
      providerDisplayName({ ...config, name: "" }, instance, manifest),
    ).toBe("Spotify");
  });

  it("falls back on the default name the server gave it", () => {
    expect(
      providerDisplayName({ ...config, name: null }, undefined, manifest),
    ).toBe("Spotify (kitchen)");
  });

  it("falls back on the manifest name", () => {
    expect(
      providerDisplayName(
        { ...config, name: null, default_name: null },
        undefined,
        manifest,
      ),
    ).toBe("Spotify");
  });

  it("is empty when nothing names the provider", () => {
    expect(
      providerDisplayName({ ...config, name: null, default_name: null }),
    ).toBe("");
  });
});

describe("a provider that ships with the server", () => {
  it("reads the flag off the manifest", () => {
    expect(isBuiltinProvider(providerManifest({ builtin: true }))).toBe(true);
    expect(isBuiltinProvider(providerManifest({ builtin: false }))).toBe(false);
  });

  it("claims nothing about a provider whose manifest is missing", () => {
    expect(isBuiltinProvider(undefined)).toBe(false);
  });
});

describe("a plugin that lets an app play to Music Assistant", () => {
  it("is a plugin whose manifest says it provides audio sources", () => {
    expect(
      isAudioSourcePlugin(
        providerManifest({
          type: ProviderType.PLUGIN,
          provides: [ProviderOffering.AUDIO_SOURCE],
        }),
      ),
    ).toBe(true);
  });

  it("is no provider of another type that says so", () => {
    expect(
      isAudioSourcePlugin(
        providerManifest({
          type: ProviderType.PLAYER,
          provides: [ProviderOffering.AUDIO_SOURCE],
        }),
      ),
    ).toBe(false);
  });

  it("is no plugin without it, or providing nothing at all", () => {
    expect(
      isAudioSourcePlugin(
        providerManifest({
          type: ProviderType.PLUGIN,
          provides: [ProviderOffering.RADIO],
        }),
      ),
    ).toBe(false);
    expect(
      isAudioSourcePlugin(providerManifest({ type: ProviderType.PLUGIN })),
    ).toBe(false);
    expect(isAudioSourcePlugin(undefined)).toBe(false);
  });
});

describe("a plugin that brings AI or speech", () => {
  it.each([ProviderOffering.AI, ProviderOffering.TTS])(
    "is a plugin whose manifest says it provides %s",
    (offering) => {
      expect(
        isAIServicePlugin(
          providerManifest({ type: ProviderType.PLUGIN, provides: [offering] }),
        ),
      ).toBe(true);
    },
  );

  it("is no provider of another type that says so", () => {
    expect(
      isAIServicePlugin(
        providerManifest({
          type: ProviderType.MUSIC,
          provides: [ProviderOffering.AI],
        }),
      ),
    ).toBe(false);
  });

  it("is no plugin without either, or providing nothing at all", () => {
    expect(
      isAIServicePlugin(
        providerManifest({
          type: ProviderType.PLUGIN,
          provides: [ProviderOffering.SCROBBLE],
        }),
      ),
    ).toBe(false);
    expect(
      isAIServicePlugin(providerManifest({ type: ProviderType.PLUGIN })),
    ).toBe(false);
    expect(isAIServicePlugin(undefined)).toBe(false);
  });
});

describe("who maintains a provider", () => {
  it.each([
    [ProviderTier.COMMUNITY, true],
    [ProviderTier.CORE, false],
  ])("reads tier %s as community: %s", (tier, expected) => {
    expect(isCommunityProvider(providerManifest({ tier }))).toBe(expected);
  });

  it("counts a manifest without a tier as core", () => {
    const manifest = providerManifest();
    delete (manifest as Partial<typeof manifest>).tier;
    expect(isCommunityProvider(manifest)).toBe(false);
    expect(isCommunityProvider(undefined)).toBe(false);
  });

  it("lists the people behind a provider, leaving out the project handle", () => {
    expect(
      getProviderMaintainers(
        providerManifest({
          codeowners: ["@jane", "@Music-Assistant", "@john"],
        }),
      ),
    ).toEqual(["@jane", "@john"]);
  });

  it("names nobody for a provider only the project owns", () => {
    expect(
      getProviderMaintainers(
        providerManifest({ codeowners: ["@music-assistant"] }),
      ),
    ).toEqual([]);
  });

  it("sends help to the maintainer's support link", () => {
    expect(
      getProviderHelpUrl(
        providerManifest({
          domain: "spotify",
          support_url: "https://github.com/jane/spotify/issues",
        }),
      ),
    ).toBe("https://github.com/jane/spotify/issues");
  });

  it("sends help for one from the community catalog to its issues without a support link", () => {
    expect(
      getProviderHelpUrl(
        providerManifest({ domain: "radio" }),
        "https://github.com/jane/radio",
      ),
    ).toBe("https://github.com/jane/radio/issues");
  });

  it("sends help for one from the community catalog to its support link", () => {
    expect(
      getProviderHelpUrl(
        providerManifest({
          domain: "radio",
          support_url: "https://example.org/help",
        }),
        "https://github.com/jane/radio",
      ),
    ).toBe("https://example.org/help");
  });

  it.each([null, "", "javascript:alert(1)"])(
    "opens a labelled problem report when the support link is %j",
    (support_url) => {
      expect(
        getProviderHelpUrl(
          providerManifest({
            domain: "ytmusic",
            name: "YouTube Music",
            support_url,
          }),
        ),
      ).toBe(
        "https://github.com/music-assistant/support/issues/new?template=1_bug_report.yml&labels=triage%2Cyoutube_music&title=YouTube+Music%3A+",
      );
    },
  );

  it("encodes a support label that is not a plain word", () => {
    expect(
      getProviderHelpUrl(
        providerManifest({
          domain: "spotify_connect",
          name: "Spotify Connect",
        }),
      ),
    ).toBe(
      "https://github.com/music-assistant/support/issues/new?template=1_bug_report.yml&labels=triage%2CSpotify+Connect&title=Spotify+Connect%3A+",
    );
  });

  describe("with a problem to report", () => {
    const prefill = {
      summary: "A pause or stop between tracks",
      version: "2.10.0b5",
      details: "Device: Google Nest Mini\nFlow mode: on",
    };

    it("prefills the problem report with the summary, the version and the details", () => {
      const url = new URL(
        getProviderHelpUrl(
          providerManifest({ domain: "chromecast", name: "Chromecast" }),
          undefined,
          prefill,
        ),
      );

      expect(`${url.origin}${url.pathname}`).toBe(
        "https://github.com/music-assistant/support/issues/new",
      );
      expect(Object.fromEntries(url.searchParams)).toEqual({
        template: "1_bug_report.yml",
        labels: "triage,chromecast",
        title: "Chromecast: A pause or stop between tracks",
        version: "2.10.0b5",
        additional: "Device: Google Nest Mini\nFlow mode: on",
      });
    });

    it("prefills what happened and the AI analysis when there are any", () => {
      const url = new URL(
        getProviderHelpUrl(
          providerManifest({ domain: "chromecast", name: "Chromecast" }),
          undefined,
          {
            ...prefill,
            description: "It stops after every track",
            aiAnalysis: "Flow mode is off.",
          },
        ),
      );

      expect(url.searchParams.get("what_happened")).toBe(
        "It stops after every track",
      );
      expect(url.searchParams.get("ai_analysis")).toBe("Flow mode is off.");
    });

    it("leaves out what happened and the AI analysis when they are empty", () => {
      const url = new URL(
        getProviderHelpUrl(undefined, undefined, {
          ...prefill,
          description: "",
          aiAnalysis: "",
        }),
      );

      expect(url.searchParams.has("what_happened")).toBe(false);
      expect(url.searchParams.has("ai_analysis")).toBe(false);
    });

    it("shortens the AI analysis first to keep the link short enough for GitHub", () => {
      // text in another script takes several characters per letter in a link
      const description = "Воспроизведение останавливается. ".repeat(20);
      const link = getProviderHelpUrl(undefined, undefined, {
        ...prefill,
        description,
        aiAnalysis: "Анализ. ".repeat(1000),
      });
      const url = new URL(link);

      expect(link.length).toBeLessThanOrEqual(8000);
      expect(url.searchParams.get("ai_analysis")).toMatch(/^Анализ\. .*…$/);
      expect(url.searchParams.get("what_happened")).toBe(description);
      expect(url.searchParams.get("additional")).toBe(prefill.details);
    });

    it("shortens what happened once the AI analysis is left out", () => {
      const link = getProviderHelpUrl(undefined, undefined, {
        ...prefill,
        description: "停止".repeat(2000),
        aiAnalysis: "分析".repeat(2000),
      });
      const url = new URL(link);

      expect(link.length).toBeLessThanOrEqual(8000);
      expect(url.searchParams.has("ai_analysis")).toBe(false);
      expect(url.searchParams.get("what_happened")).toMatch(/^(停止)+停?…$/);
    });

    it("leaves the title to the reporter without a summary", () => {
      const url = new URL(
        getProviderHelpUrl(
          providerManifest({ domain: "chromecast", name: "Chromecast" }),
          undefined,
          { ...prefill, summary: "" },
        ),
      );

      expect(url.searchParams.get("title")).toBe("Chromecast: ");
    });

    it("sends the report to the maintainer's support link, without a prefill", () => {
      expect(
        getProviderHelpUrl(
          providerManifest({
            domain: "spotify",
            support_url: "https://github.com/jane/spotify/issues",
          }),
          undefined,
          prefill,
        ),
      ).toBe("https://github.com/jane/spotify/issues");
    });

    it("sends the report for one from the community catalog to its issues, without a prefill", () => {
      expect(
        getProviderHelpUrl(
          providerManifest({ domain: "radio" }),
          "https://github.com/jane/radio",
          prefill,
        ),
      ).toBe("https://github.com/jane/radio/issues");
    });

    it("reports a problem about no provider with the summary as its title and only the triage label", () => {
      const url = new URL(getProviderHelpUrl(undefined, undefined, prefill));

      expect(`${url.origin}${url.pathname}`).toBe(
        "https://github.com/music-assistant/support/issues/new",
      );
      expect(Object.fromEntries(url.searchParams)).toEqual({
        template: "1_bug_report.yml",
        labels: "triage",
        title: "A pause or stop between tracks",
        version: "2.10.0b5",
        additional: "Device: Google Nest Mini\nFlow mode: on",
      });
    });

    it("leaves the title of a report about no provider to the reporter without a summary", () => {
      const url = new URL(
        getProviderHelpUrl(undefined, undefined, { ...prefill, summary: "" }),
      );

      expect(url.searchParams.get("title")).toBe("");
    });
  });
});

describe("provider documentation", () => {
  it("links to the documentation of the manifest", () => {
    expect(
      getProviderDocumentationUrl(
        providerManifest({ documentation: "http://example.com/docs" }),
      ),
    ).toBe("http://example.com/docs");
  });

  it.each([null, "", "javascript:alert(1)"])(
    "gives no link when the documentation is %j",
    (documentation) => {
      expect(
        getProviderDocumentationUrl(providerManifest({ documentation })),
      ).toBeUndefined();
    },
  );

  it("gives no link for an unknown provider", () => {
    expect(getProviderDocumentationUrl(undefined)).toBeUndefined();
  });

  it.each([
    ["https://example.com/docs", "https://example.com/docs"],
    ["http://example.com/docs", undefined],
  ])("opens %s of a community provider as %s", (documentation, url) => {
    const manifest = providerManifest({ documentation });

    expect(
      getProviderDocumentationUrl({
        ...manifest,
        tier: ProviderTier.COMMUNITY,
      }),
    ).toBe(url);
    expect(getProviderDocumentationUrl(manifest, true)).toBe(url);
  });
});

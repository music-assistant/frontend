import {
  type CommunityProvider,
  CommunityProviderState,
} from "@/plugins/api/interfaces";
import { describe, expect, it, vi } from "vitest";
import { communityProvider } from "../../tests/fixtures/communityProvider";
import { providerManifest } from "../../tests/fixtures/providerManifest";
import {
  canChoosePrereleases,
  canRetryCommunityVersion,
  countCommunityUpdates,
  formatCatalogDate,
  getCommunityIconUrl,
  getCommunityLinkUrl,
  getCommunityStateLabel,
  getCommunityStateText,
  getCommunityUpdateOutcome,
  getInstalledCommunityProviders,
  getRepositoryUrl,
  hasCommunityUpdate,
  isCommunityInstalled,
  isCommunityProblem,
  isCommunityRunning,
  isCommunityStepBack,
  splitCommunityCredits,
} from "./community_catalog";

const ERROR = { error_code: 61, message: "It does not run." };

describe("the state of one from the community catalog", () => {
  it.each([
    [CommunityProviderState.AVAILABLE, false, false, false],
    [CommunityProviderState.INSTALLED, true, true, false],
    [CommunityProviderState.UPDATE_AVAILABLE, true, true, false],
    [CommunityProviderState.RESTART_REQUIRED, true, true, false],
    [CommunityProviderState.WITHDRAWN, true, true, false],
    [CommunityProviderState.BLOCKED, true, false, true],
    [CommunityProviderState.UNAVAILABLE, true, false, true],
  ])(
    "%s: installed %s, running %s, a problem %s",
    (state, installed, running, problem) => {
      const provider = communityProvider("radio", { state });

      expect(isCommunityInstalled(provider)).toBe(installed);
      expect(isCommunityRunning(provider)).toBe(running);
      expect(isCommunityProblem(provider)).toBe(problem);
    },
  );

  it.each([
    [CommunityProviderState.INSTALLED, undefined],
    [CommunityProviderState.UPDATE_AVAILABLE, undefined],
    [
      CommunityProviderState.RESTART_REQUIRED,
      "settings.catalog.community.state.restart_required",
    ],
    [
      CommunityProviderState.BLOCKED,
      "settings.catalog.community.state.blocked",
    ],
    [
      CommunityProviderState.UNAVAILABLE,
      "settings.catalog.community.state.unavailable",
    ],
    [
      CommunityProviderState.WITHDRAWN,
      "settings.catalog.community.state.withdrawn",
    ],
  ])("labels %s as %s", (state, label) => {
    expect(getCommunityStateLabel(communityProvider("radio", { state }))).toBe(
      label,
    );
  });

  it("says why it does not run before what the catalog says about it", () => {
    expect(
      getCommunityStateText(
        communityProvider("radio", { error: ERROR, reason: "Abuse" }),
      ),
    ).toBe("It does not run.");
    expect(
      getCommunityStateText(communityProvider("radio", { reason: "Abuse" })),
    ).toBe("Abuse");
    expect(getCommunityStateText(communityProvider("radio"))).toBe("");
  });
});

describe("updates of one from the community catalog", () => {
  it.each([
    [CommunityProviderState.UPDATE_AVAILABLE, "1.2.0", true],
    [CommunityProviderState.UNAVAILABLE, "1.2.0", true],
    [CommunityProviderState.BLOCKED, "1.2.0", true],
    [CommunityProviderState.UNAVAILABLE, null, false],
    [CommunityProviderState.INSTALLED, null, false],
    [CommunityProviderState.RESTART_REQUIRED, null, false],
    [CommunityProviderState.AVAILABLE, null, false],
  ])("%s with %s on offer has an update: %s", (state, version, update) => {
    expect(
      hasCommunityUpdate(
        communityProvider("radio", { state, update_version: version }),
      ),
    ).toBe(update);
  });

  it("offers to try a failed version again only while it is the one on offer", () => {
    const installed = (overrides: Partial<CommunityProvider>) =>
      communityProvider("radio", {
        state: CommunityProviderState.INSTALLED,
        installed_version: "1.1.0",
        latest_version: "1.2.0",
        ...overrides,
      });

    expect(
      canRetryCommunityVersion(installed({ failed_version: "1.2.0" })),
    ).toBe(true);
    expect(canRetryCommunityVersion(installed({}))).toBe(false);
    // a newer version than the failed one is an ordinary update
    expect(
      canRetryCommunityVersion(
        installed({
          state: CommunityProviderState.UPDATE_AVAILABLE,
          failed_version: "1.2.0",
          latest_version: "1.3.0",
        }),
      ),
    ).toBe(false);
    // nothing to try while the catalog offers no version
    expect(
      canRetryCommunityVersion(
        installed({
          state: CommunityProviderState.WITHDRAWN,
          failed_version: "1.2.0",
        }),
      ),
    ).toBe(false);
  });
});

describe("going back to a lower version", () => {
  const installed = (from: string, to: string | null) =>
    communityProvider("radio", {
      state: CommunityProviderState.UPDATE_AVAILABLE,
      installed_version: from,
      latest_version: to,
      update_version: to,
    });

  it.each([
    ["1.3.0", "1.2.0", true],
    ["1.10.0", "1.9.0", true],
    ["2.0.0", "1.9.9", true],
    ["1.2.10", "1.2.9", true],
    ["1.9.0", "1.10.0", false],
    ["1.2.0", "1.2.0", false],
    ["1.2.0", null, false],
  ])("from %s to %s is a step back: %s", (from, to, stepBack) => {
    expect(isCommunityStepBack(installed(from, to))).toBe(stepBack);
  });

  it("does not count as an update", () => {
    expect(
      countCommunityUpdates([
        installed("1.1.0", "1.2.0"),
        installed("1.3.0", "1.2.0"),
      ]),
    ).toBe(1);
  });
});

describe("canChoosePrereleases", () => {
  const { AVAILABLE, INSTALLED } = CommunityProviderState;

  it.each<[string, Partial<CommunityProvider>, boolean]>([
    ["there is one", { prerelease_version: "1.3.0" }, true],
    ["they are on", { prereleases: true, prerelease_version: null }, true],
    ["there is none", { prereleases: false, prerelease_version: null }, false],
    ["the server does not know them", {}, false],
    [
      "it is not installed",
      { state: AVAILABLE, prerelease_version: "1.3.0" },
      false,
    ],
  ])("when %s", (_case, overrides, expected) => {
    expect(
      canChoosePrereleases(
        communityProvider("radio", { state: INSTALLED, ...overrides }),
      ),
    ).toBe(expected);
  });
});

describe("getCommunityUpdateOutcome", () => {
  const after = (overrides: Partial<CommunityProvider>) =>
    communityProvider("radio", {
      state: CommunityProviderState.INSTALLED,
      installed_version: "1.1.0",
      latest_version: "1.2.0",
      ...overrides,
    });

  it("is updated once the version runs", () => {
    expect(
      getCommunityUpdateOutcome(after({ installed_version: "1.2.0" }), "1.2.0"),
    ).toBe("updated");
  });

  it("waits for a restart that makes the version live", () => {
    const pending = after({
      state: CommunityProviderState.RESTART_REQUIRED,
      pending_version: "1.2.0",
      // a version tried again keeps its failed mark until it runs
      failed_version: "1.2.0",
    });

    expect(getCommunityUpdateOutcome(pending, "1.2.0")).toBe("restart");
  });

  it("waits for a restart also when the one updated does not run", () => {
    const pending = after({
      state: CommunityProviderState.UNAVAILABLE,
      pending_version: "1.2.0",
    });

    expect(getCommunityUpdateOutcome(pending, "1.2.0")).toBe("restart");
  });

  it("is no restart without a version, or for another version", () => {
    const pending = after({
      state: CommunityProviderState.UNAVAILABLE,
      pending_version: "1.2.0",
    });

    expect(getCommunityUpdateOutcome(pending, null)).toBe("failed");
    expect(getCommunityUpdateOutcome(pending, "1.3.0")).toBe("failed");
    expect(
      getCommunityUpdateOutcome(after({ pending_version: null }), null),
    ).toBe("failed");
  });

  it("failed when the server put the previous version back, skipped it or no longer lists it", () => {
    expect(
      getCommunityUpdateOutcome(after({ failed_version: "1.2.0" }), "1.2.0"),
    ).toBe("failed");
    expect(
      getCommunityUpdateOutcome(
        after({ state: CommunityProviderState.UPDATE_AVAILABLE }),
        "1.2.0",
      ),
    ).toBe("failed");
    expect(getCommunityUpdateOutcome(undefined, "1.2.0")).toBe("failed");
  });
});

describe("getInstalledCommunityProviders", () => {
  it("lists the installed ones by name, running or not", () => {
    const named = (
      domain: string,
      name: string,
      state: CommunityProviderState,
    ) =>
      communityProvider(domain, {
        state,
        manifest: providerManifest({ domain, name }),
      });

    const installed = getInstalledCommunityProviders([
      named("zebra", "Zebra radio", CommunityProviderState.INSTALLED),
      named("offer", "Offered", CommunityProviderState.AVAILABLE),
      named("alpha", "alpha FM", CommunityProviderState.BLOCKED),
    ]);

    expect(installed.map((provider) => provider.domain)).toEqual([
      "alpha",
      "zebra",
    ]);
  });
});

describe("getRepositoryUrl", () => {
  it("points at the repository on GitHub", () => {
    expect(getRepositoryUrl("jane/radio")).toBe(
      "https://github.com/jane/radio",
    );
  });
});

describe("formatCatalogDate", () => {
  it("shows a date the way the locale writes it", () => {
    expect(formatCatalogDate("2026-11-02T12:00:00Z", "en-US")).toBe(
      "Nov 2, 2026",
    );
    expect(formatCatalogDate("2026-11-02T12:00:00Z", "nl-NL")).toBe(
      "2 nov 2026",
    );
  });

  it("shows the day in UTC, whatever the time zone", () => {
    // midnight in UTC is still the day before there
    vi.stubEnv("TZ", "America/Los_Angeles");
    try {
      expect(formatCatalogDate("2026-11-02T00:00:00Z", "en-US")).toBe(
        "Nov 2, 2026",
      );
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("is empty for a value that is not a date", () => {
    expect(formatCatalogDate("soon", "en-US")).toBe("");
  });
});

describe("getCommunityLinkUrl", () => {
  it("only links to an https address", () => {
    expect(getCommunityLinkUrl("https://example.org/why")).toBe(
      "https://example.org/why",
    );
    expect(getCommunityLinkUrl("http://example.org/why")).toBeUndefined();
    expect(getCommunityLinkUrl("javascript:alert(1)")).toBeUndefined();
    expect(getCommunityLinkUrl("not a url")).toBeUndefined();
    expect(getCommunityLinkUrl(null)).toBeUndefined();
  });
});

describe("splitCommunityCredits", () => {
  it("keeps a text without links as one piece of text", () => {
    expect(splitCommunityCredits("Made by me / you")).toEqual([
      { text: "Made by me / you" },
    ]);
    expect(splitCommunityCredits("")).toEqual([]);
  });

  it("turns a markdown link with an https address into a link", () => {
    expect(
      splitCommunityCredits(
        "Made possible by: [QQMusicApi](https://github.com/L-1124/QQMusicApi) / thanks",
      ),
    ).toEqual([
      { text: "Made possible by: " },
      { text: "QQMusicApi", url: "https://github.com/L-1124/QQMusicApi" },
      { text: " / thanks" },
    ]);
  });

  it("keeps only the text of a link that is not https", () => {
    expect(
      splitCommunityCredits("[a](http://x.y) and [b](javascript:alert(1))"),
    ).toEqual([
      { text: "a", url: undefined },
      { text: " and " },
      { text: "b", url: undefined },
    ]);
  });

  it("keeps parentheses in the address of a link", () => {
    expect(
      splitCommunityCredits(
        "See [API](https://example.org/wiki/API_(music)) (thanks)",
      ),
    ).toEqual([
      { text: "See " },
      { text: "API", url: "https://example.org/wiki/API_(music)" },
      { text: " (thanks)" },
    ]);
  });

  it("leaves images and other markup as text", () => {
    expect(
      splitCommunityCredits("![x](https://t.example/p.png) **b**"),
    ).toEqual([{ text: "![x](https://t.example/p.png) **b**" }]);
  });
});

describe("getCommunityIconUrl", () => {
  it("shows the icon only as a data URI of an image", () => {
    expect(getCommunityIconUrl("data:image/png;base64,iVBORw0KGgo=")).toBe(
      "data:image/png;base64,iVBORw0KGgo=",
    );
    expect(getCommunityIconUrl("https://tracker.example/icon.png")).toBe(
      undefined,
    );
    expect(getCommunityIconUrl("data:text/html,<script>")).toBe(undefined);
    expect(getCommunityIconUrl(null)).toBe(undefined);
  });
});

import {
  getProviderPageEntries,
  navigateFromPage,
  openItemFromPage,
  openProviderPage,
  openProviderPageWindow,
  routePagePath,
} from "@/helpers/provider_pages";
import {
  MediaType,
  type MediaItemType,
  type ProviderInstance,
  type ProviderManifest,
  type ProviderPage,
  ProviderType,
  Scope,
} from "@/plugins/api/interfaces";
import router from "@/plugins/router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { providerInstance } from "../../tests/fixtures/providerInstance";
import { providerManifest } from "../../tests/fixtures/providerManifest";

const { apiMock, ingressMock, toastMock } = vi.hoisted(() => ({
  apiMock: {
    baseUrl: "",
    isRemoteConnection: { value: false },
    serverInfo: { value: { internal_url: null as string | null } },
    openProviderPage: vi.fn<(instanceId: string) => Promise<string>>(),
    getItemByUri: vi.fn(),
    getProvider: vi.fn(
      (id: string) =>
        ({
          spotify: { instance_id: "spotify--1", domain: "spotify" },
          builtin: { instance_id: "builtin", domain: "builtin" },
        })[id],
    ),
  },
  ingressMock: vi.fn(() => false),
  toastMock: { info: vi.fn(), warning: vi.fn() },
}));

vi.mock("vue-sonner", () => ({ toast: toastMock }));
vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));
vi.mock("@/plugins/api", () => ({ api: apiMock }));
vi.mock("@/helpers/ingress", () => ({
  isHomeAssistantIngressSession: ingressMock,
}));
vi.mock("@/plugins/router", async () => {
  const { createMemoryHistory, createRouter } =
    await vi.importActual<typeof import("vue-router")>("vue-router");
  const view = { template: "<div />" };
  return {
    default: createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: "/", name: "discover", component: view },
        { path: "/albums/:provider/:itemId", name: "album", component: view },
        {
          path: "/provider-page/:instanceId/:path(.*)*",
          name: "provider-page",
          component: view,
        },
        { path: "/:pathMatch(.*)*", name: "not-found", component: view },
      ],
    }),
  };
});

const STATS: ProviderPage = {
  label: "Listening stats",
  scope: Scope.LIBRARY_READ,
  icon: "mdi-chart-line",
};
const ADDRESS = "provider_page/abc123/";
const HOME_ADDRESS = "http://192.168.1.3:8095";

describe("getProviderPageEntries", () => {
  const holdsAll = () => true;

  it("offers the page of an available instance, as its manifest declares it", () => {
    expect(
      getProviderPageEntries(
        [instance("stats")],
        { stats: manifest("stats", STATS) },
        holdsAll,
      ),
    ).toEqual([
      {
        instanceId: "stats",
        label: "Listening stats",
        icon: "mdi-chart-line",
        instanceName: undefined,
      },
    ]);
  });

  it.each([
    ["an instance that is not available", { available: false }, STATS],
    ["a provider without a page", {}, null],
    ["a provider from an older server", {}, undefined],
  ] as [string, Partial<ProviderInstance>, ProviderPage | null | undefined][])(
    "offers nothing for %s",
    (_case, overrides, page) => {
      expect(
        getProviderPageEntries(
          [instance("stats", overrides)],
          { stats: manifest("stats", page) },
          holdsAll,
        ),
      ).toEqual([]);
    },
  );

  it("offers nothing when the user lacks the page's scope", () => {
    const hasScope = vi.fn((scope: Scope) => scope !== Scope.LIBRARY_READ);

    expect(
      getProviderPageEntries(
        [instance("stats")],
        { stats: manifest("stats", STATS) },
        hasScope,
      ),
    ).toEqual([]);
    expect(hasScope).toHaveBeenCalledWith(Scope.LIBRARY_READ);
  });

  it.each(["mdi-Chart", "fa-chart", "<svg/>", null])(
    "draws the neutral icon for the declared icon %s",
    (icon) => {
      const [entry] = getProviderPageEntries(
        [instance("stats")],
        { stats: manifest("stats", { ...STATS, icon }) },
        holdsAll,
      );

      expect(entry.icon).toBeNull();
    },
  );

  it("names the instance only when its provider offers more than one, sorted by label", () => {
    const entries = getProviderPageEntries(
      [
        instance("stats--2", { domain: "stats", name: "Kitchen" }),
        instance("stats--1", { domain: "stats", name: " " }),
        instance("frame", { domain: "frame" }),
      ],
      {
        stats: manifest("stats", STATS),
        frame: manifest("frame", { ...STATS, label: "Art frame" }),
      },
      holdsAll,
    );

    expect(entries.map((e) => [e.label, e.instanceName])).toEqual([
      ["Art frame", undefined],
      ["Listening stats", "Kitchen"],
      // an instance renamed to blanks is named after its provider
      ["Listening stats", "Stats"],
    ]);
  });
});

describe("openProviderPageWindow", () => {
  let click: ReturnType<typeof vi.spyOn>;
  const opened = () =>
    click.mock.contexts.map((anchor: unknown) =>
      (anchor as HTMLAnchorElement).getAttribute("href"),
    );

  beforeEach(() => {
    vi.clearAllMocks();
    apiMock.baseUrl = "http://ma.local:8095";
    apiMock.isRemoteConnection = ref(false);
    apiMock.serverInfo.value = { internal_url: HOME_ADDRESS };
    apiMock.openProviderPage.mockResolvedValue(ADDRESS);
    ingressMock.mockReturnValue(false);
    click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("opens the page on the server address on a direct connection", async () => {
    await openProviderPageWindow("stats");

    expect(apiMock.openProviderPage).toHaveBeenCalledExactlyOnceWith("stats");
    expect(opened()).toEqual([`http://ma.local:8095/${ADDRESS}`]);
    expect(toastMock.info).not.toHaveBeenCalled();
    expect(toastMock.warning).not.toHaveBeenCalled();
  });

  it("keeps the base path of the server address", async () => {
    apiMock.baseUrl = "https://example.org/music/";

    await openProviderPageWindow("stats");

    expect(opened()).toEqual([`https://example.org/music/${ADDRESS}`]);
  });

  it.each([
    ["Home Assistant Ingress", () => ingressMock.mockReturnValue(true)],
    ["Remote Access", () => (apiMock.isRemoteConnection.value = true)],
  ])(
    "opens on the home network address under %s, and says so",
    async (_way, connect) => {
      connect();

      await openProviderPageWindow("stats");

      expect(opened()).toEqual([`${HOME_ADDRESS}/${ADDRESS}`]);
      expect(toastMock.info).toHaveBeenCalledExactlyOnceWith(
        "provider_pages.home_network",
      );
    },
  );

  it("opens nothing without a home network address, and says so", async () => {
    apiMock.isRemoteConnection.value = true;
    apiMock.serverInfo.value.internal_url = null;

    await openProviderPageWindow("stats");

    expect(opened()).toEqual([]);
    expect(toastMock.warning).toHaveBeenCalledExactlyOnceWith(
      "provider_pages.unavailable",
    );
  });

  it.each([
    ["add?uri=library%3A%2F%2Ftrack%2F5", "add?uri=library%3A%2F%2Ftrack%2F5"],
    ["chapters/edit#top", "chapters/edit#top"],
    ["a..b/c", "a..b/c"],
  ])("opens the page at the path %s", async (path, tail) => {
    await openProviderPageWindow("stats", path);

    expect(opened()).toEqual([`http://ma.local:8095/${ADDRESS}${tail}`]);
  });

  it.each([
    "https://example.org/x",
    "javascript:alert(1)",
    "//example.org/x",
    "/api",
    "\\api",
    "../../api",
    "a/../../api",
    "a\\..\\api",
    "%2e%2e/api",
    ".%2E/api",
    "..%2Fapi",
    "a%2fb",
    "a%5Cb",
    ".\t./api",
    ".\n./api",
    "a/.\r./../api",
    " ../api",
    "\u0000../api",
    "a b",
    "a\u007fb",
  ])("opens the page itself for the path %j", async (path) => {
    await openProviderPageWindow("stats", path);

    expect(opened()).toEqual([`http://ma.local:8095/${ADDRESS}`]);
  });

  it("keeps the fragment of the path in the url", async () => {
    await openProviderPageWindow("stats", "edit?x=1#advanced");

    expect(opened()).toEqual([
      `http://ma.local:8095/${ADDRESS}edit?x=1#advanced`,
    ]);
  });

  it("opens the page at the path on the home network address", async () => {
    ingressMock.mockReturnValue(true);

    await openProviderPageWindow("stats", "add?uri=x");

    expect(opened()).toEqual([`${HOME_ADDRESS}/${ADDRESS}add?uri=x`]);
  });

  it("opens nothing when the server refuses, leaving the message to the api", async () => {
    apiMock.openProviderPage.mockRejectedValue(new Error("no page"));

    await openProviderPageWindow("stats");

    expect(opened()).toEqual([]);
    expect(toastMock.info).not.toHaveBeenCalled();
    expect(toastMock.warning).not.toHaveBeenCalled();
  });
});

describe("pages inside the app", () => {
  const current = () => router.currentRoute.value;

  beforeEach(async () => {
    vi.clearAllMocks();
    await router.push("/");
  });

  it("open on the app's route, at the path and query of the page", async () => {
    await openProviderPage("tonie--1", "add?uri=library%3A%2F%2Ftrack%2F5");

    expect(current().name).toBe("provider-page");
    expect(current().params.instanceId).toBe("tonie--1");
    expect(current().query).toEqual({ q: "uri=library%3A%2F%2Ftrack%2F5" });
    expect(apiMock.openProviderPage).not.toHaveBeenCalled();
    expect(routePagePath(current())).toBe("add?uri=library%3A%2F%2Ftrack%2F5");
  });

  it("keep a page's query out of the query the rest of the app reads", async () => {
    await openProviderPage(
      "tonie--1",
      "edit?player=x&frameless=1&showFullscreenPlayer=1",
    );

    expect(Object.keys(current().query)).toEqual(["q"]);
    expect(current().fullPath).not.toMatch(/[?&](player|frameless)=/);
    expect(routePagePath(current())).toBe(
      "edit?player=x&frameless=1&showFullscreenPlayer=1",
    );
  });

  it.each([
    ["chapters/edit#advanced", {}],
    ["edit?x=1#advanced", { q: "x=1" }],
  ])(
    "open at the fragment of %s, a link's or an action's, as the route's hash",
    async (path, query) => {
      await openProviderPage("tonie--1", path);

      expect(current().hash).toBe("#advanced");
      expect(current().query).toEqual(query);
      expect(routePagePath(current())).toBe(path);
    },
  );

  it("give a page none of the app's own query", async () => {
    await router.push(
      "/provider-page/tonie--1/chapters?player=x&q=from%3Dlinks",
    );

    expect(routePagePath(current())).toBe("chapters?from=links");
  });

  it("open at their root for a path that could leave the page", async () => {
    await openProviderPage("tonie--1", "../../api");

    expect(current().path).toBe("/provider-page/tonie--1/");
    expect(routePagePath(current())).toBe("");
  });

  it.each([
    ["/provider-page/tonie--1/chapters/", "chapters/"],
    ["/provider-page/tonie--1/a%20b/c", "a%20b/c"],
    ["/provider-page/tonie--1", ""],
    ["/provider-page/tonie--1/chapters#part2", "chapters#part2"],
  ])("keep the path of the route %s as %s", async (path, pagePath) => {
    await router.push(path);

    expect(routePagePath(current())).toBe(pagePath);
  });

  describe("navigate", () => {
    it("goes to a path of the app", async () => {
      expect(await navigateFromPage("/albums/library/12")).toBe(true);

      expect(current().name).toBe("album");
    });

    it.each([
      ["a path without its leading slash", "albums/library/12"],
      ["an external url", "https://example.org/albums"],
      ["a path no route of the app has", "/nothing/here"],
      ["another provider page", "/provider-page/other--1/"],
    ])("refuses %s", async (_case, path) => {
      expect(await navigateFromPage(path)).toBe(false);

      expect(current().name).toBe("discover");
    });
  });

  describe("openItem", () => {
    const album = {
      item_id: "12",
      provider: "library",
      media_type: MediaType.ALBUM,
    } as MediaItemType;
    const live = () => new AbortController().signal;

    it.each(["library://album/12", "spotify://album/12"])(
      "opens the view of the item the server resolves %s to",
      async (uri) => {
        apiMock.getItemByUri.mockResolvedValue(album);

        expect(await openItemFromPage(uri, live())).toBe(true);

        expect(apiMock.getItemByUri).toHaveBeenCalledWith(uri, {
          suppressGlobalError: true,
        });
        expect(current().fullPath).toBe("/albums/library/12");
      },
    );

    it("answers false for a uri the server cannot resolve", async () => {
      apiMock.getItemByUri.mockRejectedValue(new Error("not found"));

      expect(await openItemFromPage("library://album/404", live())).toBe(false);

      expect(current().name).toBe("discover");
    });

    it.each([
      "https://example.org/album/12",
      "http://192.168.1.1/admin",
      "file:///etc/passwd",
      "javascript:alert(1)",
      "deezer://album/12",
      "builtin://track/http://192.168.1.1/admin",
      "library://cassette/12",
      "library://album/",
      "library:album:12",
    ])("refuses %s without asking the server", async (uri) => {
      expect(await openItemFromPage(uri, live())).toBe(false);

      expect(apiMock.getItemByUri).not.toHaveBeenCalled();
      expect(current().name).toBe("discover");
    });

    it("leaves the view as it is when the page is gone before the item is found", async () => {
      let found: (item: MediaItemType) => void = () => {};
      apiMock.getItemByUri.mockReturnValue(
        new Promise((resolve) => (found = resolve)),
      );
      const page = new AbortController();

      const opening = openItemFromPage("library://album/12", page.signal);
      page.abort();
      found(album);

      expect(await opening).toBe(false);
      expect(current().name).toBe("discover");
    });
  });
});

function instance(
  instanceId: string,
  overrides: Partial<ProviderInstance> = {},
): ProviderInstance {
  return providerInstance({
    type: ProviderType.PLUGIN,
    domain: instanceId,
    name: instanceId,
    instance_id: instanceId,
    ...overrides,
  });
}

function manifest(
  domain: string,
  page: ProviderPage | null | undefined,
): ProviderManifest {
  const name = domain.charAt(0).toUpperCase() + domain.slice(1);
  return { ...providerManifest({ domain, name }), page };
}

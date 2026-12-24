import {
  type PageRequest,
  pageRequestPath,
  pageTarget,
  relayPageRequest,
} from "@/helpers/provider-page/relay";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { apiMock, ingressMock } = vi.hoisted(() => ({
  apiMock: {
    baseUrl: "",
    isRemoteConnection: { value: false },
    serverInfo: { value: {} },
    openProviderPage: vi.fn<(instanceId: string) => Promise<string>>(),
    sendHttpProxyRequest: vi.fn(),
  },
  ingressMock: vi.fn(() => false),
}));

vi.mock("@/plugins/api", () => ({ api: apiMock }));
vi.mock("@/helpers/ingress", () => ({
  isHomeAssistantIngressSession: ingressMock,
}));

const SESSION = "provider_page/abc123/";

describe("pageRequestPath", () => {
  it.each([
    ["https://page.invalid/api/state?x=1", "api/state?x=1"],
    ["https://page.invalid/", ""],
    // the url parser resolves dot segments on the page's own origin
    ["https://page.invalid/a/../../api", "api"],
    ["https://page.invalid/a/%2e%2e/b", "b"],
    // the query takes no part in routing
    [
      "https://page.invalid/item?uri=library%3A%2F%2Ftrack%2F1",
      "item?uri=library%3A%2F%2Ftrack%2F1",
    ],
  ])("names %s as %s", (url, path) => {
    expect(pageRequestPath(url)).toBe(path);
  });

  it.each([
    "https://example.org/api",
    "http://page.invalid/api",
    "https://page.invalid:8443/api",
    "data:text/plain,hi",
    "https://page.invalid/..%2F..%2Fapi",
    "https://page.invalid/a%2fb",
    "https://page.invalid/a%5Cb",
    "https://page.invalid/a%5cb",
  ])("refuses %s", (url) => {
    expect(pageRequestPath(url)).toBeNull();
  });
});

describe("pageTarget", () => {
  const session = new URL(`http://ma.local:8095/music/${SESSION}`);

  it("keeps a path inside the session", () => {
    expect(pageTarget(session, "api/state?x=1")?.href).toBe(
      `http://ma.local:8095/music/${SESSION}api/state?x=1`,
    );
  });

  it.each(["../../api", "%2e%2e/%2e%2e/api", "../abc1234/x"])(
    "refuses %s, which leaves the session",
    (path) => {
      expect(pageTarget(session, path)).toBeNull();
    },
  );
});

describe("relayPageRequest", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let instance = 0;
  // each test its own instance, since the app keeps an address per instance
  let instanceId: string;

  const relay = (overrides: Partial<PageRequest> = {}) =>
    relayPageRequest(
      instanceId,
      {
        url: "https://page.invalid/api/state",
        method: "GET",
        headers: {},
        body: null,
        ...overrides,
      },
      new AbortController().signal,
    );

  beforeEach(() => {
    vi.clearAllMocks();
    instanceId = `stats--${++instance}`;
    apiMock.baseUrl = "http://ma.local:8095";
    apiMock.isRemoteConnection.value = false;
    apiMock.openProviderPage.mockResolvedValue(SESSION);
    ingressMock.mockReturnValue(false);
    fetchMock = vi.fn(async () => new Response("ok"));
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends a request into the page's session without credentials", async () => {
    const body = new TextEncoder().encode("{}").buffer;

    const response = await relay({
      url: "https://page.invalid/api/save?x=1",
      method: "post",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        authorization: "Bearer secret",
        cookie: "a=b",
      },
      body,
    });

    expect(await response.text()).toBe("ok");
    expect(apiMock.openProviderPage).toHaveBeenCalledExactlyOnceWith(
      instanceId,
    );
    const [target, init] = fetchMock.mock.calls[0];
    expect(String(target)).toBe(`http://ma.local:8095/${SESSION}api/save?x=1`);
    expect(init).toMatchObject({
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
      },
      body,
      redirect: "error",
      credentials: "omit",
    });
    expect(Object.keys(init.headers)).toEqual(["content-type", "accept"]);
  });

  it("sends the Home Assistant Ingress cookie along under Ingress", async () => {
    ingressMock.mockReturnValue(true);
    apiMock.baseUrl = "http://ha.local:8123/api/hassio_ingress/token";

    await relay();

    const [target, init] = fetchMock.mock.calls[0];
    expect(String(target)).toBe(
      `http://ha.local:8123/api/hassio_ingress/token/${SESSION}api/state`,
    );
    expect(init.credentials).toBe("same-origin");
  });

  it("keeps the page's address for its next requests", async () => {
    await relay();
    await relay();

    expect(apiMock.openProviderPage).toHaveBeenCalledOnce();
  });

  it("asks once for a fresh address when the address lapsed", async () => {
    apiMock.openProviderPage
      .mockResolvedValueOnce("provider_page/old/")
      .mockResolvedValueOnce("provider_page/new/");
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 410 }))
      .mockResolvedValueOnce(new Response(null, { status: 410 }));

    const response = await relay();

    expect(response.status).toBe(410);
    expect(fetchMock.mock.calls.map(([target]) => String(target))).toEqual([
      "http://ma.local:8095/provider_page/old/api/state",
      "http://ma.local:8095/provider_page/new/api/state",
    ]);
  });

  it.each([
    ["another origin", { url: "https://example.org/api" }],
    ["an encoded slash", { url: "https://page.invalid/..%2Fapi" }],
    ["a method the server refuses", { method: "HEAD" }],
    ["a method the server refuses", { method: "OPTIONS" }],
  ])("refuses %s without sending it", async (_case, overrides) => {
    await expect(relay(overrides)).rejects.toThrow(TypeError);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(apiMock.openProviderPage).not.toHaveBeenCalled();
  });

  it("answers 413 for a body over 1 MiB without sending it", async () => {
    const atLimit = await relay({
      method: "POST",
      body: new ArrayBuffer(1024 * 1024),
    });
    const response = await relay({
      method: "POST",
      body: new ArrayBuffer(1024 * 1024 + 1),
    });

    expect(atLimit.status).toBe(200);
    expect(response.status).toBe(413);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  describe("over Remote Access", () => {
    beforeEach(() => {
      apiMock.isRemoteConnection.value = true;
      apiMock.sendHttpProxyRequest.mockResolvedValue({
        status: 201,
        headers: { "Content-Type": "application/json" },
        body: new TextEncoder().encode('{"ok":true}'),
      });
    });

    it("sends the request with its body through the remote connection", async () => {
      const response = await relay({
        url: "https://page.invalid/api/save?x=1",
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: new TextEncoder().encode("{}").buffer,
      });

      expect(apiMock.sendHttpProxyRequest).toHaveBeenCalledExactlyOnceWith(
        "PUT",
        `/${SESSION}api/save?x=1`,
        { "content-type": "application/json" },
        new TextEncoder().encode("{}"),
      );
      expect(fetchMock).not.toHaveBeenCalled();
      expect(response.status).toBe(201);
      expect(response.headers.get("content-type")).toBe("application/json");
      expect(await response.json()).toEqual({ ok: true });
    });

    it("answers 413 for a body over 64 KiB", async () => {
      const response = await relay({
        method: "POST",
        body: new ArrayBuffer(64 * 1024 + 1),
      });

      expect(response.status).toBe(413);
      expect(apiMock.sendHttpProxyRequest).not.toHaveBeenCalled();
    });
  });
});

import ProviderPagePickerDialog from "@/components/ProviderPagePickerDialog.vue";
import type { PageBridgeHost } from "@/helpers/provider-page/bridge";
import { MediaType } from "@/plugins/api/interfaces";
import ProviderPageView from "@/views/ProviderPageView.vue";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { relayMock, connectMock, disconnectMock, routeMock, searchedTypes } =
  vi.hoisted(() => ({
    relayMock: vi.fn(),
    connectMock: vi.fn(),
    disconnectMock: vi.fn(),
    routeMock: {
      name: "provider-page",
      params: { instanceId: "demo--1" },
      path: "/provider-page/demo--1/chapters",
      query: {},
      hash: "",
    },
    searchedTypes: [] as unknown[][],
  }));

vi.mock("@/helpers/provider-page/relay", () => ({
  relayPageRequest: relayMock,
}));
// the bridge has tests of its own; here it only hands the view its host
vi.mock("@/helpers/provider-page/bridge", () => ({
  connectPageBridge: connectMock,
}));
vi.mock("@/plugins/api", () => {
  const api = {
    getProviderManifest: () => ({
      domain: "demo",
      name: "Story Box",
      page: { label: "Story builder" },
    }),
    providers: { "demo--1": { domain: "demo", name: "Kids room box" } },
  };
  return { api, default: api };
});
vi.mock("@/plugins/router", () => ({
  default: { push: vi.fn(), resolve: vi.fn() },
}));
vi.mock("@/plugins/eventbus", () => ({ eventbus: { emit: vi.fn() } }));
// like the real search, it takes the media types it searches once, as it mounts
vi.mock("@/components/MediaSearch.vue", async () => {
  const { defineComponent, h } = await import("vue");
  return {
    default: defineComponent({
      props: {
        inputId: { type: String, default: "" },
        allowedMediaTypes: { type: Array, default: () => [] },
        excludeUris: { type: Array, default: () => [] },
      },
      setup: (props) => {
        searchedTypes.push([...props.allowedMediaTypes]);
        return () => h("input");
      },
    }),
  };
});
vi.mock("vue-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("vue-router")>()),
  useRoute: () => routeMock,
}));

const PAGE = "<h1>Chapters</h1>";
const passthroughStub = { template: "<div><slot /></div>" };

describe("ProviderPageView", () => {
  let wrapper: VueWrapper;

  const mountView = async (
    stubs: Record<string, unknown> = { ProviderPagePickerDialog: true },
  ) => {
    wrapper = mount(ProviderPageView, {
      global: {
        mocks: { $t: (key: string) => key },
        stubs: { ProviderIcon: true, ...stubs },
      },
    });
    await flushPromises();
  };
  const frame = () => wrapper.find("iframe");
  const reload = () =>
    wrapper
      .findAll("button")
      .find((button) => button.text() === "reload")!
      .trigger("click");
  const host = (call = 0): PageBridgeHost => connectMock.mock.calls[call][2];

  beforeEach(() => {
    vi.clearAllMocks();
    connectMock.mockReturnValue(disconnectMock);
    routeMock.hash = "";
    searchedTypes.length = 0;
  });

  afterEach(() => {
    wrapper.unmount();
  });

  it("shows the page in its frame, with the bridge bound to its document", async () => {
    relayMock.mockResolvedValue(new Response(PAGE));

    await mountView();

    expect(relayMock).toHaveBeenCalledWith(
      "demo--1",
      expect.objectContaining({
        url: "https://page.invalid/chapters",
        method: "GET",
      }),
      expect.any(AbortSignal),
    );
    const srcdoc = frame().attributes("srcdoc")!;
    expect(srcdoc).toContain(PAGE);
    const [element, token] = connectMock.mock.calls[0];
    expect(element).toBe(frame().element);
    expect(srcdoc).toContain(`const TOKEN = "${token}";`);
  });

  it("opens the page at the fragment of its route", async () => {
    routeMock.hash = "#advanced";
    relayMock.mockResolvedValue(new Response(PAGE));

    await mountView();

    const srcdoc = frame().attributes("srcdoc")!;
    expect(srcdoc).toContain(
      '<base href="https://page.invalid/chapters#advanced">',
    );
  });

  it.each([404, 500, 410])(
    "shows the failure with a Reload button when the page answers %s",
    async (status) => {
      relayMock.mockResolvedValueOnce(new Response("Gone", { status }));

      await mountView();

      expect(frame().exists()).toBe(false);
      expect(wrapper.text()).toContain("provider_pages.failed");
      expect(wrapper.text()).not.toContain("Gone");

      relayMock.mockResolvedValueOnce(new Response(PAGE));
      await reload();
      await flushPromises();

      expect(relayMock).toHaveBeenCalledTimes(2);
      expect(frame().attributes("srcdoc")).toContain(PAGE);
    },
  );

  it("lets the user pick for the page, until the bridge disconnects", async () => {
    relayMock.mockResolvedValue(new Response(PAGE));
    await mountView();
    const dialog = () => wrapper.findComponent(ProviderPagePickerDialog);
    const options = { mediaTypes: [MediaType.ALBUM], multiple: true };

    const added = host().pick(options, new AbortController().signal);
    await flushPromises();

    expect(dialog().props()).toMatchObject({
      open: true,
      domain: "demo",
      label: "Story builder",
      ...options,
    });
    dialog().vm.$emit("done", ["library://album/1"]);
    expect(await added).toEqual(["library://album/1"]);
    await flushPromises();
    expect(dialog().props("open")).toBe(false);

    const bridge = new AbortController();
    const dropped = host().pick(options, bridge.signal);
    await flushPromises();
    expect(dialog().props("open")).toBe(true);
    bridge.abort();
    expect(await dropped).toEqual([]);
    await flushPromises();
    expect(dialog().props("open")).toBe(false);
  });

  it("searches only the media types of each pick, also right after another", async () => {
    relayMock.mockResolvedValue(new Response(PAGE));
    // the real dialog keeps its content mounted while it animates closed
    await mountView({
      Dialog: { props: ["open"], template: "<div><slot /></div>" },
      DialogContent: passthroughStub,
      DialogDescription: passthroughStub,
      DialogFooter: passthroughStub,
      DialogHeader: passthroughStub,
      DialogTitle: passthroughStub,
    });
    const signal = new AbortController().signal;

    const first = host().pick(
      { mediaTypes: [MediaType.TRACK], multiple: false },
      signal,
    );
    await flushPromises();
    wrapper.findComponent(ProviderPagePickerDialog).vm.$emit("done", []);
    await first;
    void host().pick(
      { mediaTypes: [MediaType.ALBUM], multiple: false },
      signal,
    );
    await flushPromises();

    expect(searchedTypes).toEqual([[MediaType.TRACK], [MediaType.ALBUM]]);
  });

  it("shows that the page left, with a Reload button that brings it back", async () => {
    relayMock.mockImplementation(async () => new Response(PAGE));
    await mountView();
    const firstToken = connectMock.mock.calls[0][1];

    host().left();
    await flushPromises();

    expect(frame().exists()).toBe(false);
    expect(disconnectMock).toHaveBeenCalledOnce();
    expect(wrapper.text()).toContain("provider_pages.left");

    await reload();
    await flushPromises();

    expect(frame().attributes("srcdoc")).toContain(PAGE);
    expect(connectMock).toHaveBeenCalledTimes(2);
    expect(connectMock.mock.calls[1][1]).not.toBe(firstToken);
  });
});

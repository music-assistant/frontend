import {
  buildPageDocument,
  type PageTheme,
} from "@/helpers/provider-page/document";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type PageMessage = Record<string, unknown>;
type PageWindow = {
  parent: { postMessage: ReturnType<typeof vi.fn> };
  addEventListener: Document["addEventListener"];
  fetch: typeof fetch;
  musicAssistant: Record<string, unknown> & {
    toast: (message: unknown, type?: unknown) => void;
    setTitle: (text: unknown) => void;
    openItem: (uri: unknown) => Promise<boolean>;
    navigate: (path: unknown) => Promise<boolean>;
    pick: (options?: unknown) => Promise<string[]>;
    watchVisualizer: (
      options: unknown,
      onFrame: (frame: unknown) => void,
    ) => () => void;
  };
};

const THEME: PageTheme = { scheme: "light", tokens: {} };
const PAGE = `<!doctype html><html><head></head><body>
  <a id="own" href="edit?x=1">Edit</a>
  <a id="blank" href="host" target="_blank">Host</a>
  <a id="external" href="https://example.org/help">Help</a>
  <a id="jump" href="#part2">Jump</a>
  <a id="section" href="edit#advanced">Advanced</a>
  <h2 id="part2">Part 2</h2>
  <a name="legacy">Legacy</a>
</body></html>`;

const encode = (text: string) => new TextEncoder().encode(text);

// The bridge client as the app puts it into a page, run against that page's
// document, in a window of its own whose parent is the app.
const runClient = (pagePath = "chapters/") => {
  const built = buildPageDocument(PAGE, pagePath, THEME);
  const doc = new DOMParser().parseFromString(built.html, "text/html");
  const script = doc.querySelector("script")!.textContent!;
  const pageWindow = {
    parent: { postMessage: vi.fn() },
    // the parsed page has no window, so its document, where a bubbling click
    // stops last before the window, stands in for it
    addEventListener: doc.addEventListener.bind(doc),
  } as unknown as PageWindow;
  new Function("window", "document", script)(pageWindow, doc);
  const [connect, , transfer] = pageWindow.parent.postMessage.mock.calls[0];
  const app: MessagePort = transfer[0];
  const received: PageMessage[] = [];
  app.onmessage = (event) => received.push(event.data);
  return { built, doc, pageWindow, connect, app, received };
};

describe("the bridge client", () => {
  let page: ReturnType<typeof runClient>;
  const reply = (message: PageMessage) => page.app.postMessage(message);
  const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

  beforeEach(() => {
    page = runClient();
  });

  afterEach(() => {
    page.app.close();
  });

  it("connects once, with its document's token and its end of a channel", () => {
    expect(page.pageWindow.parent.postMessage).toHaveBeenCalledOnce();
    expect(page.connect).toEqual({ op: "connect", token: page.built.token });
    expect(page.app.constructor.name).toBe("MessagePort");
  });

  describe("the page's fetch", () => {
    it("hands a request to the app and streams the answer back", async () => {
      const response = page.pageWindow.fetch(
        "https://page.invalid/chapters/api/save",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: "x" },
          body: '{"name":"Bedtime"}',
        },
      );

      await vi.waitFor(() => expect(page.received).toHaveLength(1));
      const [request] = page.received;
      expect(request).toEqual({
        op: "fetch",
        id: 1,
        url: "https://page.invalid/chapters/api/save",
        method: "POST",
        headers: { "content-type": "application/json" },
        body: expect.any(ArrayBuffer),
      });
      expect(new TextDecoder().decode(request.body as ArrayBuffer)).toBe(
        '{"name":"Bedtime"}',
      );

      reply({
        op: "response",
        id: 1,
        status: 201,
        statusText: "Created",
        contentType: "application/json",
      });
      reply({ op: "chunk", id: 1, bytes: encode('{"saved"') });
      reply({ op: "chunk", id: 1, bytes: encode(':"Bedtime"}') });
      reply({ op: "end", id: 1 });

      const answer = await response;
      expect(answer.status).toBe(201);
      expect(answer.statusText).toBe("Created");
      expect(answer.headers.get("content-type")).toBe("application/json");
      expect(await answer.json()).toEqual({ saved: "Bedtime" });
    });

    it("gives an answer of a status without a body none", async () => {
      const response = page.pageWindow.fetch(
        "https://page.invalid/chapters/api/state",
      );
      await vi.waitFor(() => expect(page.received).toHaveLength(1));

      reply({ op: "response", id: 1, status: 204, statusText: "" });

      const answer = await response;
      expect(answer.status).toBe(204);
      expect(answer.body).toBeNull();
    });

    it("fails as the app reports, before or during the answer", async () => {
      const refused = page.pageWindow.fetch("https://page.invalid/a");
      const cut = page.pageWindow.fetch("https://page.invalid/b");
      await vi.waitFor(() => expect(page.received).toHaveLength(2));

      reply({ op: "error", id: 1, message: "TypeError: not for the page" });
      reply({ op: "response", id: 2, status: 200, statusText: "" });
      reply({ op: "error", id: 2, message: "TypeError: connection lost" });

      await expect(refused).rejects.toThrow("TypeError: not for the page");
      await expect((await cut).text()).rejects.toThrow("connection lost");
    });

    it("refuses another origin without asking the app", async () => {
      await expect(
        page.pageWindow.fetch("https://example.org/api"),
      ).rejects.toThrow(TypeError);

      await settle();
      expect(page.received).toEqual([]);
    });

    it("tells the app when the page aborts a request it waits for", async () => {
      const controller = new AbortController();
      const response = page.pageWindow.fetch("https://page.invalid/a", {
        signal: controller.signal,
      });
      await vi.waitFor(() => expect(page.received).toHaveLength(1));

      controller.abort();

      await expect(response).rejects.toThrow();
      await vi.waitFor(() =>
        expect(page.received.at(-1)).toEqual({ op: "abort", id: 1 }),
      );
    });

    it("tells the app when the page aborts while the answer streams", async () => {
      const controller = new AbortController();
      const response = page.pageWindow.fetch("https://page.invalid/a", {
        signal: controller.signal,
      });
      await vi.waitFor(() => expect(page.received).toHaveLength(1));
      reply({ op: "response", id: 1, status: 200, statusText: "" });
      const answer = await response;

      controller.abort();

      await expect(answer.text()).rejects.toThrow();
      await vi.waitFor(() =>
        expect(page.received.at(-1)).toEqual({ op: "abort", id: 1 }),
      );
    });

    it("tells the app when the page cancels the answer, and ignores the rest", async () => {
      const response = page.pageWindow.fetch("https://page.invalid/a");
      await vi.waitFor(() => expect(page.received).toHaveLength(1));
      reply({ op: "response", id: 1, status: 200, statusText: "" });
      const answer = await response;

      await answer.body!.cancel();
      reply({ op: "chunk", id: 1, bytes: encode("late") });
      reply({ op: "end", id: 1 });

      await vi.waitFor(() =>
        expect(page.received.at(-1)).toEqual({ op: "abort", id: 1 }),
      );
      await settle();
      expect(page.received).toHaveLength(2);
    });

    it("does not tell the app about a request that already ended", async () => {
      const controller = new AbortController();
      const response = page.pageWindow.fetch("https://page.invalid/a", {
        signal: controller.signal,
      });
      await vi.waitFor(() => expect(page.received).toHaveLength(1));
      reply({ op: "response", id: 1, status: 200, statusText: "" });
      reply({ op: "end", id: 1 });
      expect(await (await response).text()).toBe("");

      controller.abort();

      await settle();
      expect(page.received).toHaveLength(1);
    });
  });

  it("applies the theme the app sends", async () => {
    reply({
      op: "theme",
      scheme: "dark",
      tokens: { "--ma-background": "#181818" },
    });

    const root = page.doc.documentElement;
    await vi.waitFor(() => expect(root.dataset.maScheme).toBe("dark"));
    expect(root.style.colorScheme).toBe("dark");
    expect(root.style.getPropertyValue("--ma-background")).toBe("#181818");
  });

  describe("window.musicAssistant", () => {
    it("asks the app to open an item or go to a view, and answers what it says", async () => {
      const opened =
        page.pageWindow.musicAssistant.openItem("library://album/1");
      const went = page.pageWindow.musicAssistant.navigate("/albums");
      await vi.waitFor(() => expect(page.received).toHaveLength(2));

      expect(page.received).toEqual([
        { op: "openItem", id: 1, uri: "library://album/1" },
        { op: "navigate", id: 2, path: "/albums" },
      ]);
      reply({ op: "done", id: 1, ok: true });
      reply({ op: "done", id: 2, ok: false });
      expect(await opened).toBe(true);
      expect(await went).toBe(false);
    });

    it("asks the app for a picker and answers the uris the user added", async () => {
      const picked = page.pageWindow.musicAssistant.pick({
        mediaTypes: ["album", { toString: () => "track" }],
        multiple: 1,
      });
      const plain = page.pageWindow.musicAssistant.pick();
      await vi.waitFor(() => expect(page.received).toHaveLength(2));

      expect(page.received).toEqual([
        { op: "pick", id: 1, mediaTypes: ["album", "track"], multiple: true },
        { op: "pick", id: 2, mediaTypes: undefined, multiple: false },
      ]);
      reply({ op: "picked", id: 1, uris: ["library://album/1"] });
      reply({ op: "picked", id: 2, uris: [] });
      expect(await picked).toEqual(["library://album/1"]);
      expect(await plain).toEqual([]);
    });

    it("sends a toast and a title as text", async () => {
      page.pageWindow.musicAssistant.toast({ toString: () => "Saved" });
      page.pageWindow.musicAssistant.setTitle(null);

      await vi.waitFor(() => expect(page.received).toHaveLength(2));
      expect(page.received).toEqual([
        { op: "toast", message: "Saved", type: "info" },
        { op: "title", text: "" },
      ]);
    });

    describe("a watch of the visualizer", () => {
      const beat = { type: "beat", downbeat: false };
      const stopped = { type: "stopped" };

      it("asks the app for the types and the player, as text", async () => {
        const { watchVisualizer } = page.pageWindow.musicAssistant;
        watchVisualizer(
          { types: new Set(["beat", new String("color")]), player: 5 },
          vi.fn(),
        );
        watchVisualizer(undefined, vi.fn());

        await vi.waitFor(() =>
          expect(page.received).toEqual([
            {
              op: "watchVisualizer",
              id: 1,
              types: ["beat", "color"],
              player: "5",
            },
            {
              op: "watchVisualizer",
              id: 2,
              types: undefined,
              player: undefined,
            },
          ]),
        );
      });

      it("hands the page its frames until it stops", async () => {
        const onFrame = vi.fn();
        const stop = page.pageWindow.musicAssistant.watchVisualizer(
          {},
          onFrame,
        );
        reply({ op: "visualizer", id: 1, frame: beat });
        reply({ op: "visualizer", id: 1, frame: stopped });
        await vi.waitFor(() =>
          expect(onFrame.mock.calls).toEqual([[beat], [stopped]]),
        );

        stop();
        stop();
        reply({ op: "visualizer", id: 1, frame: beat });
        await settle();

        expect(onFrame).toHaveBeenCalledTimes(2);
        expect(page.received.slice(1)).toEqual([{ op: "stopVisualizer" }]);
      });

      it("takes the place of the earlier one, which cannot stop it", async () => {
        const { watchVisualizer } = page.pageWindow.musicAssistant;
        const earlier = vi.fn();
        const onFrame = vi.fn();
        const stopEarlier = watchVisualizer({}, earlier);
        watchVisualizer({}, onFrame);
        stopEarlier();
        // sent before the app heard of the second one
        reply({ op: "visualizer", id: 1, frame: stopped });
        reply({ op: "visualizer", id: 2, frame: beat });

        await vi.waitFor(() =>
          expect(onFrame).toHaveBeenCalledExactlyOnceWith(beat),
        );
        expect(earlier).not.toHaveBeenCalled();
        expect(page.received.map(({ op }) => op)).toEqual([
          "watchVisualizer",
          "watchVisualizer",
        ]);
      });
    });

    it("cannot be changed by the page", () => {
      expect(Object.isFrozen(page.pageWindow.musicAssistant)).toBe(true);
      expect(page.pageWindow.musicAssistant.version).toBe(1);
    });
  });

  describe("links", () => {
    const click = (id: string) => {
      const event = new MouseEvent("click", {
        bubbles: true,
        cancelable: true,
      });
      page.doc.getElementById(id)!.dispatchEvent(event);
      return event;
    };

    it("opens one of the page's own paths through the app", async () => {
      expect(click("own").defaultPrevented).toBe(true);

      await vi.waitFor(() =>
        expect(page.received).toEqual([
          { op: "open", path: "chapters/edit?x=1" },
        ]),
      );
    });

    it("opens another of the page's paths at its fragment through the app", async () => {
      expect(click("section").defaultPrevented).toBe(true);

      await vi.waitFor(() =>
        expect(page.received).toEqual([
          { op: "open", path: "chapters/edit#advanced" },
        ]),
      );
    });

    it("opens one of the page's own paths in its own window for target _blank", async () => {
      expect(click("blank").defaultPrevented).toBe(true);

      await vi.waitFor(() =>
        expect(page.received).toEqual([
          { op: "window", path: "chapters/host" },
        ]),
      );
    });

    it("lets an external link open in a new tab", async () => {
      expect(click("external").defaultPrevented).toBe(false);

      expect(page.doc.getElementById("external")!.getAttribute("target")).toBe(
        "_blank",
      );
      await settle();
      expect(page.received).toEqual([]);
    });

    it.each([
      ["on the link", "own", "own"],
      ["on the link, in its own window", "blank", "blank"],
      ["further up", "own", "body"],
      ["for an external link", "external", "external"],
    ])(
      "leaves a click the page handled itself %s to the page",
      async (_where, link, handler) => {
        const element =
          handler === "body"
            ? page.doc.body
            : page.doc.getElementById(handler)!;
        element.addEventListener("click", (event) => event.preventDefault());

        click(link);

        await settle();
        expect(page.received).toEqual([]);
        expect(
          page.doc.getElementById("external")!.hasAttribute("target"),
        ).toBe(false);
      },
    );

    it("scrolls to a fragment of the page itself", async () => {
      const target = page.doc.getElementById("part2")!;
      target.scrollIntoView = vi.fn();

      expect(click("jump").defaultPrevented).toBe(true);

      expect(target.scrollIntoView).toHaveBeenCalledOnce();
      await settle();
      expect(page.received).toEqual([]);
    });
  });

  it.each([
    ["the element with its id", "part2", "#part2"],
    ["the element with its name", "legacy", '[name="legacy"]'],
  ])(
    "scrolls a page opened at a fragment to %s once the page is parsed",
    (_what, fragment, selector) => {
      const opened = runClient(`chapters/edit#${fragment}`);
      const target = opened.doc.querySelector<HTMLElement>(selector)!;
      target.scrollIntoView = vi.fn();

      expect(target.scrollIntoView).not.toHaveBeenCalled();
      opened.doc.dispatchEvent(new Event("DOMContentLoaded"));

      expect(target.scrollIntoView).toHaveBeenCalledOnce();
      opened.app.close();
    },
  );
});

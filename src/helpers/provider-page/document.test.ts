import bridgeClient from "@/helpers/provider-page/bridge-client.js?raw";
import {
  buildPageDocument,
  PAGE_CSP,
  type PageTheme,
  readPageTheme,
  watchPageTheme,
} from "@/helpers/provider-page/document";
import { afterEach, describe, expect, it, vi } from "vitest";

const THEME: PageTheme = {
  scheme: "dark",
  tokens: { "--ma-background": "#181818", "--ma-radius": "0.625rem" },
};

const parse = (html: string) =>
  new DOMParser().parseFromString(html, "text/html");

describe("buildPageDocument", () => {
  const page = `<!doctype html><html lang="nl"><head><title>Stats</title>
    <script>window.pageScript = true</script></head>
    <body><h1>Listening stats</h1></body></html>`;

  it("puts the app's head in front of everything the page has", () => {
    const built = buildPageDocument(page, "chapters/edit?uri=x", THEME);
    const doc = parse(built.html);
    const head = [...doc.head.children];

    expect(built.html.startsWith("<!doctype html>")).toBe(true);
    expect(head.map((node) => node.tagName)).toEqual([
      "META",
      "BASE",
      "META",
      "STYLE",
      "SCRIPT",
      "TITLE",
      "SCRIPT",
    ]);
    expect(head[0].getAttribute("http-equiv")).toBe("Content-Security-Policy");
    expect(head[0].getAttribute("content")).toBe(PAGE_CSP);
    expect(head[1].getAttribute("href")).toBe(
      "https://page.invalid/chapters/edit?uri=x",
    );
    expect(head[2].getAttribute("name")).toBe("referrer");
    expect(head[2].getAttribute("content")).toBe("no-referrer");
    expect(head[3].textContent).toBe(
      ":root{color-scheme:dark;--ma-background:#181818;--ma-radius:0.625rem}",
    );
    expect(head[4].textContent).toBe(
      bridgeClient.replace("%TOKEN%", built.token),
    );
    expect(head[6].textContent).toBe("window.pageScript = true");
    expect(doc.documentElement.getAttribute("lang")).toBe("nl");
    expect(doc.documentElement.dataset.maScheme).toBe("dark");
    expect(doc.body.innerHTML).toContain("<h1>Listening stats</h1>");
  });

  it("forbids every direct request of the page", () => {
    expect(PAGE_CSP).toContain("default-src 'none'");
    expect(PAGE_CSP).toContain("connect-src 'none'");
    expect(PAGE_CSP).toContain("form-action 'none'");
    expect(PAGE_CSP).toContain("img-src data: blob: https:");
  });

  it("gives a page of only a fragment the same head", () => {
    const doc = parse(buildPageDocument("<p>Hi</p>", "", THEME).html);

    expect(doc.head.firstElementChild?.getAttribute("content")).toBe(PAGE_CSP);
    expect(doc.querySelector("base")?.getAttribute("href")).toBe(
      "https://page.invalid/",
    );
    expect(doc.body.innerHTML).toBe("<p>Hi</p>");
  });

  it("keeps the fragment of the page's path in its base", () => {
    const doc = parse(
      buildPageDocument("<p>Hi</p>", "chapters/edit?x=1#advanced", THEME).html,
    );

    expect(doc.baseURI).toBe("https://page.invalid/chapters/edit?x=1#advanced");
  });

  it("gives each document a token of its own, in its bridge client", () => {
    const first = buildPageDocument("<p>Hi</p>", "", THEME);
    const second = buildPageDocument("<p>Hi</p>", "", THEME);

    expect(first.token).toMatch(/^[0-9a-f]{32}$/);
    expect(second.token).not.toBe(first.token);
    const script = parse(first.html).querySelector("script")!.textContent!;
    expect(script).toContain(`const TOKEN = "${first.token}";`);
    expect(script).not.toContain("%TOKEN%");
  });

  it("has a bridge client the page cannot end early", () => {
    expect(bridgeClient.toLowerCase()).not.toContain("</script");
  });
});

describe("the app's theme", () => {
  const root = document.documentElement;

  afterEach(() => {
    root.classList.remove("dark");
    root.style.removeProperty("--background");
  });

  it("reads the app's tokens as the page's variables", () => {
    root.style.setProperty("--background", "#181818");
    root.classList.add("dark");

    const theme = readPageTheme();

    expect(theme.scheme).toBe("dark");
    expect(theme.tokens["--ma-background"]).toBe("#181818");
    expect(Object.keys(theme.tokens)).toContain("--ma-font-family");
  });

  it("tells when the app's theme changes, and stops telling when stopped", async () => {
    const onChange = vi.fn();
    const stop = watchPageTheme(onChange);

    root.style.setProperty("--background", "#181818");
    root.classList.add("dark");
    await vi.waitFor(() => expect(onChange).toHaveBeenCalledOnce());
    expect(onChange.mock.calls[0][0]).toMatchObject({
      scheme: "dark",
      tokens: { "--ma-background": "#181818" },
    });

    stop();
    root.classList.remove("dark");
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(onChange).toHaveBeenCalledOnce();
  });
});

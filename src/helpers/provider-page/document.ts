// The document of a provider page as the app's frame shows it, and the app's
// theme as the page reads it.
import bridgeClient from "./bridge-client.js?raw";

/** The origin a provider page in the app sees as its own. It never resolves. */
export const PAGE_ORIGIN = "https://page.invalid";

/**
 * What a page in the app may load by itself: inline scripts and styles, and
 * images from https. Everything else goes through the app.
 */
export const PAGE_CSP =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; " +
  "img-src data: blob: https:; media-src data: blob:; font-src data:; " +
  "connect-src 'none'; form-action 'none'";

/** A provider page's document as the app's frame shows it. */
export interface PageDocument {
  html: string;
  // what the bridge client of this document, and of no other, connects with
  token: string;
}

/** The app's theme, as the CSS variables a page reads. */
export interface PageTheme {
  scheme: "light" | "dark";
  // CSS variable name to value
  tokens: Record<string, string>;
}

// the app's own tokens a page gets, each as --ma-<name>
const THEME_TOKENS = [
  "background",
  "foreground",
  "card",
  "card-foreground",
  "primary",
  "primary-foreground",
  "muted",
  "muted-foreground",
  "accent",
  "accent-foreground",
  "destructive",
  "border",
  "input",
  "ring",
  "radius",
];

/**
 * The document the app's frame shows for a provider page: the page as its
 * provider serves it, with the app's fixed head in front of everything in it.
 * Each document gets a token of its own.
 *
 * @param html - The page's document, as its provider serves it.
 * @param pagePath - Where the page is, query and fragment included, relative to
 *   its root.
 * @param theme - The app's theme.
 */
export const buildPageDocument = (
  html: string,
  pagePath: string,
  theme: PageTheme,
): PageDocument => {
  const token = newToken();
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.head.prepend(
    element(doc, "meta", {
      "http-equiv": "Content-Security-Policy",
      content: PAGE_CSP,
    }),
    element(doc, "base", { href: `${PAGE_ORIGIN}/${pagePath}` }),
    element(doc, "meta", { name: "referrer", content: "no-referrer" }),
    element(doc, "style", {}, themeCss(theme)),
    element(doc, "script", {}, bridgeClient.replace(TOKEN_MARK, token)),
  );
  doc.documentElement.setAttribute("data-ma-scheme", theme.scheme);
  return { html: `<!doctype html>${doc.documentElement.outerHTML}`, token };
};

/** The app's theme as it shows now. */
export const readPageTheme = (): PageTheme => {
  const root = document.documentElement;
  const style = getComputedStyle(root);
  const tokens = Object.fromEntries(
    THEME_TOKENS.map((name) => [
      `--ma-${name}`,
      style.getPropertyValue(`--${name}`).trim(),
    ]),
  );
  tokens["--ma-font-family"] = getComputedStyle(document.body).fontFamily;
  return {
    scheme: root.classList.contains("dark") ? "dark" : "light",
    tokens,
  };
};

/**
 * Follow the app's theme. Returns the function that stops following it.
 *
 * @param onChange - Called with the theme each time it changes.
 */
export const watchPageTheme = (
  onChange: (theme: PageTheme) => void,
): (() => void) => {
  let shown = JSON.stringify(readPageTheme());
  // the theme switches by the class on the root element
  const observer = new MutationObserver(() => {
    const theme = readPageTheme();
    const json = JSON.stringify(theme);
    if (json === shown) return;
    shown = json;
    onChange(theme);
  });
  observer.observe(document.documentElement, { attributeFilter: ["class"] });
  return () => observer.disconnect();
};

// what the bridge client holds in place of its document's token
const TOKEN_MARK = "%TOKEN%";

// crypto.randomUUID only exists in a secure context, which the app served over
// plain http is not
const newToken = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");

const themeCss = ({ scheme, tokens }: PageTheme): string =>
  `:root{color-scheme:${scheme};${Object.entries(tokens)
    .map(([name, value]) => `${name}:${value}`)
    .join(";")}}`;

const element = (
  doc: Document,
  tag: string,
  attributes: Record<string, string>,
  text = "",
): HTMLElement => {
  const node = doc.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    node.setAttribute(name, value);
  }
  node.textContent = text;
  return node;
};

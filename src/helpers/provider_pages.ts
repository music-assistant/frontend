// The pages provider instances serve, as the app's main menu lists them. A
// manifest may come from outside the project, so what it says is only ever
// shown as text, and a page only ever runs sandboxed: in the app's frame
// (helpers/provider-page) or in a tab of its own.
import { detailRoute } from "@/helpers/author_narrator";
import { isHomeAssistantIngressSession } from "@/helpers/ingress";
import { PAGE_ORIGIN } from "@/helpers/provider-page/document";
import { isPlainIconName } from "@/helpers/provider_menu_actions";
import { openLinkInNewTab } from "@/helpers/utils";
import { api } from "@/plugins/api";
import {
  MediaType,
  type ProviderInstance,
  type ProviderManifest,
  type Scope,
} from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import router from "@/plugins/router";
import type { RouteLocationNormalized } from "vue-router";
import { toast } from "vue-sonner";

/** The name of the app's route that shows a provider page. */
export const PROVIDER_PAGE_ROUTE = "provider-page";

// The app's query key that carries a page's own query. The rest of the app
// reads its own keys, such as `player`, from every route's query, so a page's
// query never mixes with them.
const PAGE_QUERY_KEY = "q";

/** A page the main menu offers. */
export interface ProviderPageEntry {
  instanceId: string;
  label: string;
  // a plain material design icon name, or null for the neutral icon
  icon: string | null;
  // the instance's name, set when more than one instance of its provider offers a page
  instanceName?: string;
}

/**
 * The pages the main menu offers: one per available instance whose provider
 * declares a page with a scope the user holds, sorted by label.
 *
 * @param providers - The provider instances the user sees.
 * @param manifests - The provider manifests, by domain.
 * @param hasScope - Whether the user holds a scope.
 */
export const getProviderPageEntries = (
  providers: readonly ProviderInstance[],
  manifests: Readonly<Record<string, ProviderManifest>>,
  hasScope: (scope: Scope) => boolean,
): ProviderPageEntry[] => {
  const offered = providers.flatMap((provider) => {
    const manifest = manifests[provider.domain];
    // an older server declares none
    const page = manifest?.page;
    if (!provider.available || !page || !hasScope(page.scope)) return [];
    return [{ provider, manifest, page }];
  });
  const perDomain = new Map<string, number>();
  for (const { provider } of offered) {
    perDomain.set(provider.domain, (perDomain.get(provider.domain) ?? 0) + 1);
  }
  return offered
    .map(({ provider, manifest, page }) => ({
      instanceId: provider.instance_id,
      label: page.label,
      icon: isPlainIconName(page.icon) ? page.icon : null,
      // an instance renamed to blanks is named after its provider
      instanceName:
        (perDomain.get(provider.domain) ?? 0) > 1
          ? provider.name.trim() || manifest.name.trim() || provider.domain
          : undefined,
    }))
    .sort(
      (a, b) =>
        compareText(a.label, b.label) ||
        compareText(a.instanceName ?? "", b.instanceName ?? ""),
    );
};

/**
 * Open the page a provider instance serves, inside the app.
 *
 * @param instanceId - The provider instance that serves the page.
 * @param path - A relative path (query and fragment allowed) inside the page to
 *   open it at; a path that could leave the page opens the page itself.
 */
export const openProviderPage = async (
  instanceId: string,
  path = "",
): Promise<void> => {
  const url = new URL(isPagePath(path) ? path : "", `${PAGE_ORIGIN}/`);
  await router.push({
    path: `/${PROVIDER_PAGE_ROUTE}/${encodeURIComponent(instanceId)}/${url.pathname.slice(1)}`,
    query: url.search ? { [PAGE_QUERY_KEY]: url.search.slice(1) } : {},
    hash: url.hash,
  });
};

/**
 * Open the page a provider instance serves in a new tab. On a direct
 * connection it opens on the server's address; under Home Assistant Ingress
 * or over Remote Access on the server's home network address, which the user
 * is told. A failure is reported by the api.
 *
 * @param instanceId - The provider instance that serves the page.
 * @param path - A relative path (query and fragment allowed) inside the page to
 *   open it at; a path that could leave the page opens the page itself.
 */
export const openProviderPageWindow = async (
  instanceId: string,
  path = "",
): Promise<void> => {
  let address: string;
  try {
    address = await api.openProviderPage(instanceId);
  } catch {
    // the api reports the failure itself
    return;
  }
  if (
    !api.isRemoteConnection.value &&
    !isHomeAssistantIngressSession(api.serverInfo.value)
  ) {
    openLinkInNewTab(pageUrl(address, path, api.baseUrl));
    return;
  }
  // Ingress and Remote Access cannot carry a page opened in its own tab, so
  // it can only open on the server's own address on the home network
  const internalUrl = api.serverInfo.value?.internal_url;
  if (!internalUrl) {
    toast.warning($t("provider_pages.unavailable"));
    return;
  }
  openLinkInNewTab(pageUrl(address, path, internalUrl));
  toast.info($t("provider_pages.home_network"));
};

/**
 * The path, query and fragment included, of the provider page a route of the
 * app shows.
 *
 * @param route - A route of a provider page.
 */
export const routePagePath = (
  route: Pick<RouteLocationNormalized, "path" | "query" | "hash">,
): string => {
  // the route keeps the path percent encoded, as the page asked for it
  const pathname = route.path.split("/").slice(3).join("/");
  const query = route.query[PAGE_QUERY_KEY];
  const search = typeof query === "string" && query ? `?${query}` : "";
  return `${pathname}${search}${route.hash}`;
};

/**
 * Go to a path of the app, as a provider page asks. A path only the not-found
 * route matches and a provider page are refused. Returns whether it went
 * there.
 *
 * @param path - The path of the app, such as `/albums`.
 */
export const navigateFromPage = async (path: string): Promise<boolean> => {
  if (!path.startsWith("/")) return false;
  const route = router.resolve(path);
  if (
    !route.matched.length ||
    route.name === "not-found" ||
    route.name === PROVIDER_PAGE_ROUTE
  ) {
    return false;
  }
  return !(await router.push(route));
};

/**
 * Open the view of the item a uri names, as a provider page asks. The server
 * resolves the uri for the user; anything but the uri of a media item, such
 * as a web address, is refused. Returns whether the view opened.
 *
 * @param uri - The item's uri, such as `library://album/12`.
 * @param signal - Once aborted, the view stays as it is, also when the item
 *   was still being looked up.
 */
export const openItemFromPage = async (
  uri: string,
  signal: AbortSignal,
): Promise<boolean> => {
  if (!isMediaUri(uri)) return false;
  try {
    const item = await api.getItemByUri(uri, { suppressGlobalError: true });
    if (signal.aborted) return false;
    return !(await router.push(detailRoute(item)));
  } catch {
    return false;
  }
};

// A path stays inside the page: it names no other origin and climbs out of
// none of its folders, also not through an encoded slash, which a proxy such
// as Home Assistant Ingress may decode before it resolves the path, nor
// through a control character or whitespace, which a browser drops or trims
// as it parses a url.
const isPagePath = (path: string): boolean => {
  const pathname = path.split(/[?#]/, 1)[0];
  return (
    ![...path].some((char) => char <= " " || char === "\u007f") &&
    !/^[a-z][a-z\d+.-]*:/i.test(path) &&
    !/^[/\\]/.test(path) &&
    !/%(2f|5c)/i.test(pathname) &&
    !pathname
      .split(/[/\\]/)
      .some((segment) => segment.replace(/%2e/gi, ".") === "..")
  );
};

// A media item's uri: `library://album/12`, or `spotify://track/1` of a
// provider the user has, so a page cannot have the server look up a web
// address; the item ids of the builtin provider are web addresses
const MEDIA_TYPES = new Set<string>(Object.values(MediaType));
const isMediaUri = (uri: string): boolean => {
  const match = /^([^:/]+):\/\/([^/]+)\/./.exec(uri);
  if (!match || !MEDIA_TYPES.has(match[2])) return false;
  if (match[1] === "library") return true;
  const provider = api.getProvider(match[1]);
  return !!provider && provider.domain !== "builtin";
};

const compareText = (a: string, b: string): number =>
  a.localeCompare(b, undefined, { sensitivity: "base" });

// The url of a path inside the page, or of the page itself for a path that
// could leave it. The resolved url is checked once more against the page's
// own address, so a url the browser reads differently cannot leave it either.
const pageUrl = (address: string, path: string, base = ""): string => {
  // the page's address is relative to the server's, which may carry a base path
  const page = new URL(address, base.endsWith("/") ? base : `${base}/`);
  const target = new URL(isPagePath(path) ? path : "", page);
  return target.origin === page.origin &&
    target.pathname.startsWith(page.pathname)
    ? target.href
    : page.href;
};

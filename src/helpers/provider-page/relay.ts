// The app's side of a provider page's requests: it sends a request to one of
// the page's own paths to the provider, over the connection the app has, and
// nothing anywhere else.
import { isHomeAssistantIngressSession } from "@/helpers/ingress";
import { api } from "@/plugins/api";
import { PAGE_ORIGIN } from "./document";

/** A request a page makes, as it reaches the app. */
export interface PageRequest {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: ArrayBuffer | null;
}

// the methods the server allows on a page's paths
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];
const HEADERS = ["content-type", "accept"];
const BODY_LIMIT = 1024 * 1024;
// a request over Remote Access has to fit in one message
const REMOTE_BODY_LIMIT = 64 * 1024;
const NULL_BODY_STATUSES = [101, 103, 204, 205, 304];
// only parses the server's paths over Remote Access, which knows no address
const REMOTE_BASE = "http://remote.invalid/";

// the page address of each instance, kept while the app runs
const addresses = new Map<string, string>();

/**
 * Send a page's request to its provider and return the answer. A request
 * that is not for one of the page's own paths, or uses a method the server
 * does not allow, is refused with a TypeError; a body that is too large is
 * answered with 413 without sending it.
 *
 * @param instanceId - The provider instance whose page made the request.
 * @param request - The request, its url on the page's own origin.
 * @param signal - Aborts the request.
 */
export const relayPageRequest = async (
  instanceId: string,
  request: PageRequest,
  signal: AbortSignal,
): Promise<Response> => {
  const path = pageRequestPath(request.url);
  const method = request.method.toUpperCase();
  if (path === null || !METHODS.includes(method)) {
    throw new TypeError("This request is not for the page");
  }
  const limit = api.isRemoteConnection.value ? REMOTE_BODY_LIMIT : BODY_LIMIT;
  if ((request.body?.byteLength ?? 0) > limit) {
    return new Response(null, { status: 413, statusText: "Content Too Large" });
  }
  const headers: Record<string, string> = {};
  for (const name of HEADERS) {
    const value = request.headers[name];
    if (typeof value === "string") headers[name] = value;
  }
  const send = async (fresh: boolean) =>
    sendToPage(
      await pageAddress(instanceId, fresh),
      path,
      method,
      headers,
      request.body,
      signal,
    );
  const response = await send(false);
  // the address lapsed, so it is asked for once more
  return response.status === 410 ? send(true) : response;
};

/**
 * The path, query included, that a url on a page's own origin names inside
 * the page, or null for a url anywhere else or a path with an encoded slash.
 *
 * @param url - The url, as the page resolved it.
 */
export const pageRequestPath = (url: string): string | null => {
  let parsed: URL;
  try {
    parsed = new URL(url, `${PAGE_ORIGIN}/`);
  } catch {
    return null;
  }
  if (parsed.origin !== PAGE_ORIGIN) return null;
  // Home Assistant Ingress decodes the path before it resolves it, so an
  // encoded slash would climb out of the page; the query takes no part in that
  if (/%(2f|5c)/i.test(parsed.pathname)) return null;
  return parsed.pathname.slice(1) + parsed.search;
};

/**
 * The url of a path inside a page's session, or null when the path would
 * leave the session.
 *
 * @param session - The url of the session, which ends in a slash.
 * @param path - The path inside the page, query included.
 */
export const pageTarget = (session: URL, path: string): URL | null => {
  const target = new URL(session.href + path);
  return target.origin === session.origin &&
    target.pathname.startsWith(session.pathname)
    ? target
    : null;
};

const pageAddress = async (
  instanceId: string,
  fresh: boolean,
): Promise<string> => {
  let address = addresses.get(instanceId);
  if (!address || fresh) {
    address = await api.openProviderPage(instanceId);
    addresses.set(instanceId, address);
  }
  return address;
};

const sendToPage = async (
  address: string,
  path: string,
  method: string,
  headers: Record<string, string>,
  body: ArrayBuffer | null,
  signal: AbortSignal,
): Promise<Response> => {
  const remote = api.isRemoteConnection.value;
  // the address is relative to the server's, which may carry a base path
  const base = (remote ? REMOTE_BASE : api.baseUrl) ?? "";
  const target = pageTarget(
    new URL(address, base.endsWith("/") ? base : `${base}/`),
    path,
  );
  if (!target) throw new TypeError("This request is not for the page");
  if (!remote) {
    return fetch(target, {
      method,
      headers,
      body,
      signal,
      redirect: "error",
      // Home Assistant Ingress admits a request by its cookie only
      credentials: isHomeAssistantIngressSession(api.serverInfo.value)
        ? "same-origin"
        : "omit",
    });
  }
  const answer = await api.sendHttpProxyRequest(
    method,
    target.pathname + target.search,
    headers,
    body ? new Uint8Array(body) : undefined,
  );
  signal.throwIfAborted();
  const contentType = Object.entries(answer.headers).find(
    ([name]) => name.toLowerCase() === "content-type",
  )?.[1];
  return new Response(
    NULL_BODY_STATUSES.includes(answer.status) ? null : answer.body.slice(),
    {
      status: answer.status,
      headers: contentType ? { "content-type": contentType } : {},
    },
  );
};

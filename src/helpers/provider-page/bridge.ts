// The app's side of the bridge to a provider page in its frame: it answers
// the messages of the page's bridge client, and only those.
import { toast } from "vue-sonner";
import { readPageTheme, watchPageTheme, type PageTheme } from "./document";
import { relayPageRequest } from "./relay";

/** What the app does for a page in its frame. */
export interface PageBridgeHost {
  instanceId: string;
  // the page's label, which titles its toasts
  label: () => string;
  // open another path of the page, on the app's route
  open: (path: string) => void;
  // open a path of the page in its own window
  openWindow: (path: string) => void;
  setTitle: (text: string) => void;
  // open the view of the item a uri names; false when it cannot
  openItem: (uri: string) => Promise<boolean>;
  // go to a path of the app; false when the page may not go there
  navigate: (path: string) => Promise<boolean>;
  // the frame navigated away from the page
  left: () => void;
}

export const TOAST_LENGTH = 200;
export const TITLE_LENGTH = 80;
// at most one toast a page shows in this many milliseconds
export const TOAST_INTERVAL = 1000;
const TOAST_TYPES = ["info", "success", "warning", "error"] as const;

type PageMessage = Record<string, unknown>;

/**
 * Connect the bridge to a page's frame, before the page loads in it. A message
 * is handled only from the frame, and only until the frame loads a second
 * document, which means the page left: the bridge then stops and tells the
 * host. Returns the function that disconnects the bridge, which also aborts
 * the page's requests in flight.
 *
 * @param frame - The frame the page loads in.
 * @param host - What the app does for the page.
 */
export const connectPageBridge = (
  frame: HTMLIFrameElement,
  host: PageBridgeHost,
): (() => void) => {
  const requests = new Map<number, AbortController>();
  let loads = 0;
  let lastToast = -Infinity;
  let stopTheme = () => {};

  const post = (message: PageMessage) =>
    frame.contentWindow?.postMessage(message, "*");

  const pushTheme = (theme: PageTheme) => post({ op: "theme", ...theme });

  const relay = async (message: PageMessage) => {
    const { id, url, method, headers, body } = message;
    if (
      typeof id !== "number" ||
      typeof url !== "string" ||
      typeof method !== "string" ||
      typeof headers !== "object" ||
      !headers ||
      !(body === null || body instanceof ArrayBuffer)
    ) {
      return;
    }
    const controller = new AbortController();
    requests.set(id, controller);
    try {
      const response = await relayPageRequest(
        host.instanceId,
        { url, method, headers: headers as Record<string, string>, body },
        controller.signal,
      );
      post({
        op: "response",
        id,
        status: response.status,
        statusText: response.statusText,
        contentType: response.headers.get("content-type") ?? "",
      });
      // a streamed answer reaches the page as it arrives
      const reader = response.body?.getReader();
      while (reader) {
        const { done, value } = await reader.read();
        if (done) break;
        post({ op: "chunk", id, bytes: value });
      }
      post({ op: "end", id });
    } catch (error) {
      if (!controller.signal.aborted) {
        post({ op: "error", id, message: String(error) });
      }
    } finally {
      requests.delete(id);
    }
  };

  const showToast = (message: unknown, type: unknown) => {
    const now = Date.now();
    if (now - lastToast < TOAST_INTERVAL) return;
    lastToast = now;
    const level = TOAST_TYPES.find((known) => known === type) ?? "info";
    toast[level](host.label(), {
      description: String(message).slice(0, TOAST_LENGTH),
    });
  };

  const answer = async (id: unknown, result: Promise<boolean>) => {
    const ok = await result;
    if (typeof id === "number") post({ op: "done", id, ok });
  };

  // the messages a page may send, by their op
  const handlers: Record<string, (message: PageMessage) => unknown> = {
    fetch: relay,
    toast: (m) => showToast(m.message, m.type),
    title: (m) => host.setTitle(String(m.text ?? "").slice(0, TITLE_LENGTH)),
    openItem: (m) => answer(m.id, host.openItem(String(m.uri))),
    navigate: (m) => answer(m.id, host.navigate(String(m.path))),
    open: (m) => host.open(String(m.path)),
    window: (m) => host.openWindow(String(m.path)),
  };

  const onMessage = (event: MessageEvent) => {
    // the frame's origin is opaque, so only its window identifies it
    if (event.source !== frame.contentWindow || loads > 1) return;
    const message = event.data as PageMessage | null;
    const handler =
      typeof message?.op === "string" &&
      Object.hasOwn(handlers, message.op) &&
      handlers[message.op];
    if (handler) void handler(message);
  };

  const disconnect = () => {
    window.removeEventListener("message", onMessage);
    frame.removeEventListener("load", onLoad);
    stopTheme();
    for (const controller of requests.values()) controller.abort();
    requests.clear();
  };

  const onLoad = () => {
    loads += 1;
    if (loads === 1) {
      pushTheme(readPageTheme());
      stopTheme = watchPageTheme(pushTheme);
      return;
    }
    disconnect();
    host.left();
  };

  window.addEventListener("message", onMessage);
  frame.addEventListener("load", onLoad);
  return disconnect;
};

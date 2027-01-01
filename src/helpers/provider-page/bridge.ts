// The app's side of the bridge to a provider page in its frame: it answers
// the messages of the page's bridge client, and only those.
import { SEARCHABLE_MEDIA_TYPES } from "@/composables/useProgressiveSearch";
import { MediaType } from "@/plugins/api/interfaces";
import {
  DEFAULT_VISUALIZER_TYPES,
  VISUALIZER_TYPES,
} from "@/plugins/visualizer-relay";
import { toast } from "vue-sonner";
import { readPageTheme, watchPageTheme, type PageTheme } from "./document";
import { relayPageRequest } from "./relay";
import { watchPageVisualizer } from "./visualizer";

/** What a page asks the user to pick. */
export interface PickOptions {
  mediaTypes: MediaType[];
  multiple: boolean;
}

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
  // open the view of the item a uri names, unless the signal aborted first;
  // false when it cannot
  openItem: (uri: string, signal: AbortSignal) => Promise<boolean>;
  // go to a path of the app; false when the page may not go there
  navigate: (path: string) => Promise<boolean>;
  // let the user pick media items in the app's own dialog, which closes once
  // the signal aborts; the uris of the items added, none on cancel
  pick: (options: PickOptions, signal: AbortSignal) => Promise<string[]>;
  // the frame navigated away from the page
  left: () => void;
}

export const TOAST_LENGTH = 200;
export const TITLE_LENGTH = 80;
// at most one toast a page shows in this many milliseconds
export const TOAST_INTERVAL = 1000;
const TOAST_TYPES = ["info", "success", "warning", "error"] as const;
// what a page picks from when it names no media types
const PICK_MEDIA_TYPES = [
  MediaType.TRACK,
  MediaType.ALBUM,
  MediaType.ARTIST,
  MediaType.PLAYLIST,
];

type PageMessage = Record<string, unknown>;

/**
 * Connect the bridge to a page's frame, before the page loads in it. The
 * bridge serves the one document the app built with the token: its bridge
 * client connects once, from the frame, and the bridge talks to that document
 * only. Once the frame loads a second document, which means the page left, the
 * bridge stops and tells the host. Returns the function that disconnects the
 * bridge, which also drops what is still under way for the page.
 *
 * @param frame - The frame the page loads in.
 * @param token - The token of the page's document, as the app built it.
 * @param host - What the app does for the page.
 */
export const connectPageBridge = (
  frame: HTMLIFrameElement,
  token: string,
  host: PageBridgeHost,
): (() => void) => {
  const requests = new Map<number, AbortController>();
  // aborted as the bridge disconnects
  const life = new AbortController();
  let port: MessagePort | undefined;
  let loads = 0;
  let lastToast = -Infinity;
  let picking = false;
  let stopTheme = () => {};
  let stopVisualizer = () => {};

  const post = (message: PageMessage, transfer: Transferable[] = []) =>
    port?.postMessage(message, transfer);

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

  const pick = async (message: PageMessage) => {
    const { id, mediaTypes, multiple } = message;
    if (typeof id !== "number") return;
    const wanted: unknown[] = Array.isArray(mediaTypes)
      ? mediaTypes
      : PICK_MEDIA_TYPES;
    const types = SEARCHABLE_MEDIA_TYPES.filter((type) =>
      wanted.includes(type),
    );
    let uris: string[] = [];
    // one picker at a time; a page asking for nothing it may pick gets none
    if (types.length && !picking) {
      picking = true;
      uris = await host.pick(
        { mediaTypes: types, multiple: multiple === true },
        life.signal,
      );
      picking = false;
    }
    post({ op: "picked", id, uris });
  };

  const watchVisualizer = (message: PageMessage) => {
    const { id, types, player } = message;
    if (typeof id !== "number") return;
    const wanted: readonly unknown[] = Array.isArray(types)
      ? types
      : DEFAULT_VISUALIZER_TYPES;
    const known = VISUALIZER_TYPES.filter((type) => wanted.includes(type));
    // a page has one watch, and a new one takes its place
    stopVisualizer();
    if (!known.length) return;
    stopVisualizer = watchPageVisualizer(
      { types: known, player: typeof player === "string" ? player : undefined },
      (frame, buffers) => post({ op: "visualizer", id, frame }, buffers),
    );
  };

  // the messages a page may send, by their op
  const handlers: Record<string, (message: PageMessage) => unknown> = {
    fetch: relay,
    abort: (m) => requests.get(m.id as number)?.abort(),
    toast: (m) => showToast(m.message, m.type),
    title: (m) => host.setTitle(String(m.text ?? "").slice(0, TITLE_LENGTH)),
    openItem: (m) => answer(m.id, host.openItem(String(m.uri), life.signal)),
    navigate: (m) => answer(m.id, host.navigate(String(m.path))),
    pick,
    open: (m) => host.open(String(m.path)),
    window: (m) => host.openWindow(String(m.path)),
    watchVisualizer,
    stopVisualizer: () => stopVisualizer(),
  };

  const onPortMessage = (event: MessageEvent) => {
    // Firefox still delivers what was on its way as the port closed
    if (life.signal.aborted) return;
    const message = event.data as PageMessage | null;
    const handler =
      typeof message?.op === "string" &&
      Object.hasOwn(handlers, message.op) &&
      handlers[message.op];
    if (handler) void handler(message);
  };

  const onConnect = (event: MessageEvent) => {
    // the frame's origin is opaque, so its window and the token identify it
    const message = event.data as PageMessage | null;
    if (
      port ||
      event.source !== frame.contentWindow ||
      message?.op !== "connect" ||
      message.token !== token ||
      !event.ports[0]
    ) {
      return;
    }
    port = event.ports[0];
    port.onmessage = onPortMessage;
    pushTheme(readPageTheme());
    stopTheme = watchPageTheme(pushTheme);
  };

  const disconnect = () => {
    window.removeEventListener("message", onConnect);
    frame.removeEventListener("load", onLoad);
    port?.close();
    stopTheme();
    stopVisualizer();
    life.abort();
    for (const controller of requests.values()) controller.abort();
    requests.clear();
  };

  const onLoad = () => {
    loads += 1;
    if (loads === 1) return;
    disconnect();
    host.left();
  };

  window.addEventListener("message", onConnect);
  frame.addEventListener("load", onLoad);
  return disconnect;
};

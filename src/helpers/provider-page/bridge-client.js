// The first script of a provider page the app shows in its frame. It hands the
// page's requests to its own paths to the app, which relays them, and offers
// the page `window.musicAssistant`. It is put into the page as it is, so it is
// plain browser JavaScript, and it must never contain a closing script tag.
(() => {
  "use strict";
  const ORIGIN = "https://page.invalid";
  // the app puts the token of this document here as it builds the document
  const TOKEN = "%TOKEN%";
  // statuses a Response may not carry a body with
  const NULL_BODY_STATUSES = [101, 103, 204, 205, 304];
  // All traffic with the app goes over this channel, whose other end the app
  // takes from this document only: a document that replaces this one in the
  // frame neither reaches the app nor hears its answers.
  const channel = new MessageChannel();
  const port = channel.port1;
  // the requests and calls waiting for the app, by id
  const waiting = new Map();
  // the page's watch of the visualizer, while it has one
  let watching;
  let lastId = 0;

  const post = (message, transfer = []) => port.postMessage(message, transfer);

  const call = (op, args) =>
    new Promise((resolve) => {
      const id = ++lastId;
      waiting.set(id, { resolve });
      post({ op, id, ...args });
    });

  // a request the page no longer waits for is dropped by the app as well
  const drop = (id) => {
    if (waiting.delete(id)) post({ op: "abort", id });
  };

  // the element a fragment names: the one with that id, else that name
  const scrollToFragment = (hash) => {
    const id = decodeURIComponent(hash.slice(1));
    (
      document.getElementById(id) ?? document.getElementsByName(id)[0]
    )?.scrollIntoView();
  };

  const applyTheme = ({ scheme, tokens }) => {
    const root = document.documentElement;
    root.dataset.maScheme = scheme;
    root.style.colorScheme = scheme;
    for (const [name, value] of Object.entries(tokens)) {
      root.style.setProperty(name, value);
    }
  };

  window.fetch = async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (url.origin !== ORIGIN) throw new TypeError("Failed to fetch");
    request.signal.throwIfAborted();
    const body = ["GET", "HEAD"].includes(request.method)
      ? null
      : await request.arrayBuffer();
    const headers = {};
    for (const name of ["content-type", "accept"]) {
      const value = request.headers.get(name);
      if (value) headers[name] = value;
    }
    return new Promise((resolve, reject) => {
      const id = ++lastId;
      const entry = { resolve, reject };
      waiting.set(id, entry);
      request.signal.addEventListener(
        "abort",
        () => {
          if (!waiting.has(id)) return;
          drop(id);
          if (entry.stream) entry.stream.error(request.signal.reason);
          else reject(request.signal.reason);
        },
        { once: true },
      );
      const message = {
        op: "fetch",
        id,
        url: url.href,
        method: request.method,
        headers,
        body,
      };
      post(message, body ? [body] : []);
    });
  };

  port.onmessage = (event) => {
    const message = event.data;
    if (message?.op === "theme") {
      applyTheme(message);
      return;
    }
    if (message?.op === "visualizer") {
      // a frame of an earlier watch may still have been on its way
      if (message.id === watching?.id) watching.onFrame(message.frame);
      return;
    }
    const entry = waiting.get(message?.id);
    if (!entry) return;
    switch (message.op) {
      case "response": {
        const body = NULL_BODY_STATUSES.includes(message.status)
          ? null
          : new ReadableStream({
              start: (controller) => (entry.stream = controller),
              cancel: () => drop(message.id),
            });
        if (!body) waiting.delete(message.id);
        entry.resolve(
          new Response(body, {
            status: message.status,
            statusText: message.statusText,
            headers: message.contentType
              ? { "content-type": message.contentType }
              : {},
          }),
        );
        break;
      }
      case "chunk":
        entry.stream?.enqueue(message.bytes);
        break;
      case "end":
        waiting.delete(message.id);
        entry.stream?.close();
        break;
      case "error": {
        waiting.delete(message.id);
        const error = new TypeError(message.message);
        if (entry.stream) entry.stream.error(error);
        else entry.reject(error);
        break;
      }
      case "done":
        waiting.delete(message.id);
        entry.resolve(message.ok);
        break;
      case "picked":
        waiting.delete(message.id);
        entry.resolve(message.uris);
        break;
    }
  };

  window.parent.postMessage({ op: "connect", token: TOKEN }, "*", [
    channel.port2,
  ]);

  // Links to the page's own paths go through the app, since the frame cannot
  // open them itself; links elsewhere open in a tab of their own. The click is
  // taken on the window as it bubbles up, after the page's handlers on the
  // document and below, and one the page handled itself is left to the page.
  window.addEventListener("click", (event) => {
    if (event.defaultPrevented) return;
    const link =
      event.target instanceof Element ? event.target.closest("a[href]") : null;
    if (!link) return;
    const url = new URL(link.getAttribute("href"), document.baseURI);
    const blank = link.getAttribute("target") === "_blank";
    if (url.origin !== ORIGIN) {
      if (url.protocol === "https:" || url.protocol === "http:") {
        link.setAttribute("target", "_blank");
      }
      return;
    }
    event.preventDefault();
    const here = new URL(document.baseURI);
    const samePage =
      url.pathname === here.pathname && url.search === here.search;
    if (samePage && url.hash && !blank) {
      scrollToFragment(url.hash);
      return;
    }
    post({
      op: blank ? "window" : "open",
      path: url.pathname.slice(1) + url.search + url.hash,
    });
  });

  // a page opened at a fragment shows that part of it, as a browser would
  const opened = new URL(document.baseURI);
  if (opened.hash) {
    document.addEventListener("DOMContentLoaded", () =>
      scrollToFragment(opened.hash),
    );
  }

  // the calls a page may make; each is one message to the app
  window.musicAssistant = Object.freeze({
    version: 1,
    pick: ({ mediaTypes, multiple = false } = {}) =>
      call("pick", {
        mediaTypes:
          mediaTypes == null ? undefined : Array.from(mediaTypes, String),
        multiple: Boolean(multiple),
      }),
    toast: (message, type = "info") =>
      post({ op: "toast", message: String(message), type: String(type) }),
    setTitle: (text) => post({ op: "title", text: String(text ?? "") }),
    openItem: (uri) => call("openItem", { uri: String(uri) }),
    navigate: (path) => call("navigate", { path: String(path) }),
    watchVisualizer: ({ types, player } = {}, onFrame) => {
      const watch = { id: ++lastId, onFrame };
      watching = watch;
      post({
        op: "watchVisualizer",
        id: watch.id,
        types: types == null ? undefined : Array.from(types, String),
        player: player == null ? undefined : String(player),
      });
      return () => {
        // a watch that another one replaced has stopped already
        if (watching !== watch) return;
        watching = undefined;
        post({ op: "stopVisualizer" });
      };
    },
  });
})();

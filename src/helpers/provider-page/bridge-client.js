// The first script of a provider page the app shows in its frame. It hands the
// page's requests to its own paths to the app, which relays them, and offers
// the page `window.musicAssistant`. It is put into the page as it is, so it is
// plain browser JavaScript, and it must never contain a closing script tag.
(() => {
  "use strict";
  const ORIGIN = "https://page.invalid";
  // statuses a Response may not carry a body with
  const NULL_BODY_STATUSES = [101, 103, 204, 205, 304];
  const host = window.parent;
  // the requests and calls waiting for the app, by id
  const waiting = new Map();
  let lastId = 0;

  const post = (message, transfer = []) =>
    host.postMessage(message, "*", transfer);

  const call = (op, args) =>
    new Promise((resolve) => {
      const id = ++lastId;
      waiting.set(id, { resolve });
      post({ op, id, ...args });
    });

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
      waiting.set(id, { resolve, reject });
      request.signal.addEventListener(
        "abort",
        () => {
          const entry = waiting.get(id);
          if (!entry) return;
          waiting.delete(id);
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

  window.addEventListener("message", (event) => {
    if (event.source !== host) return;
    const message = event.data;
    if (message?.op === "theme") {
      applyTheme(message);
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
              cancel: () => waiting.delete(message.id),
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
    }
  });

  // Links to the page's own paths go through the app, since the frame cannot
  // open them itself; links elsewhere open in a tab of their own.
  document.addEventListener(
    "click",
    (event) => {
      const link =
        event.target instanceof Element
          ? event.target.closest("a[href]")
          : null;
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
        const id = decodeURIComponent(url.hash.slice(1));
        (
          document.getElementById(id) ?? document.getElementsByName(id)[0]
        )?.scrollIntoView();
        return;
      }
      post({
        op: blank ? "window" : "open",
        path: url.pathname.slice(1) + url.search,
      });
    },
    true,
  );

  // the calls a page may make; each is one message to the app
  window.musicAssistant = Object.freeze({
    version: 1,
    toast: (message, type = "info") =>
      post({ op: "toast", message: String(message), type: String(type) }),
    setTitle: (text) => post({ op: "title", text: String(text ?? "") }),
    openItem: (uri) => call("openItem", { uri: String(uri) }),
    navigate: (path) => call("navigate", { path: String(path) }),
  });
})();

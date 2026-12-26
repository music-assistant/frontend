import {
  buildWebSocketUrl,
  getWebSocketUrlFromLocation,
} from "@/helpers/server_address";
import { afterEach, describe, expect, it } from "vitest";

const originalUrl = window.location.href;

function setLocation(url: string) {
  // setURL, as replaceState can not change the origin
  (
    window as unknown as { happyDOM: { setURL(url: string): void } }
  ).happyDOM.setURL(url);
}

afterEach(() => setLocation(originalUrl));

describe("getWebSocketUrlFromLocation", () => {
  it.each([
    ["http://ma.local:8095/#/home", "ws://ma.local:8095/ws"],
    ["https://ma.example.com/", "wss://ma.example.com/ws"],
    [
      "https://ha.example.com/api/hassio_ingress/abc/?x=1#/home",
      "wss://ha.example.com/api/hassio_ingress/abc/ws",
    ],
    ["http://ma.local:8095/ws/", "ws://ma.local:8095/ws"],
  ])("turns the page %s into %s", (page, expected) => {
    setLocation(page);
    expect(getWebSocketUrlFromLocation()).toBe(expected);
  });
});

describe("buildWebSocketUrl", () => {
  it.each([
    ["http://ma.local:8095", "ws://ma.local:8095/ws"],
    ["https://ma.example.com/", "wss://ma.example.com/ws"],
    ["https://example.com/music/", "wss://example.com/music/ws"],
    ["http://ma.local:8095/ws", "ws://ma.local:8095/ws"],
    // without a protocol
    ["192.0.2.10:8095", "ws://192.0.2.10:8095/ws"],
    ["192.0.2.10/ws/", "ws://192.0.2.10/ws"],
  ])("turns the address %s into %s", (address, expected) => {
    expect(buildWebSocketUrl(address)).toBe(expected);
  });
});

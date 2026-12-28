import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isKnownServer, rememberKnownServer } from "./known_servers";

const STORAGE_KEY = "ma_known_servers";
const remoteIdA = "ABCDEFGH1234512345ABCDEFGH";
const remoteIdB = "ZYXWVUTS9876598765ZYXWVUTS";

describe("known servers", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it("knows only the servers that were remembered", () => {
    expect(isKnownServer(remoteIdA)).toBe(false);

    rememberKnownServer(remoteIdA);

    expect(isKnownServer(remoteIdA)).toBe(true);
    expect(isKnownServer(remoteIdB)).toBe(false);
  });

  it("keeps the servers that were remembered before", () => {
    rememberKnownServer(remoteIdA);
    rememberKnownServer(remoteIdB);

    expect(isKnownServer(remoteIdA)).toBe(true);
    expect(isKnownServer(remoteIdB)).toBe(true);
  });

  it("knows a server in every notation of its remote ID, and keeps it once", () => {
    rememberKnownServer("abcdefgh-12345-12345-abcdefgh");
    rememberKnownServer(remoteIdA);

    expect(isKnownServer(remoteIdA)).toBe(true);
    expect(isKnownServer(" abcdefgh 12345 12345 abcdefgh ")).toBe(true);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toHaveLength(1);
  });

  it.each([null, "", "ABCDEFGH"])("never knows %j", (remoteId) => {
    rememberKnownServer(remoteId);

    expect(isKnownServer(remoteId)).toBe(false);
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it.each(["not json", "null", "{}", '"text"', "[1, null]"])(
    "starts over from a stored value of %s",
    (stored) => {
      localStorage.setItem(STORAGE_KEY, stored);
      expect(isKnownServer(remoteIdA)).toBe(false);

      rememberKnownServer(remoteIdA);

      expect(isKnownServer(remoteIdA)).toBe(true);
    },
  );
});

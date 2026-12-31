import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  forgetPasskeyUse,
  isPasskeyUseRemembered,
  rememberPasskeyUse,
} from "./passkey_use";

const STORAGE_KEY = "ma_passkey_used";

describe("the use of a passkey", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it("is remembered for that server only", () => {
    expect(isPasskeyUseRemembered("server-a")).toBe(false);

    rememberPasskeyUse("server-a");

    expect(isPasskeyUseRemembered("server-a")).toBe(true);
    expect(isPasskeyUseRemembered("server-b")).toBe(false);
  });

  it("is kept once per server", () => {
    rememberPasskeyUse("server-a");
    rememberPasskeyUse("server-b");
    rememberPasskeyUse("server-a");

    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual([
      "server-a",
      "server-b",
    ]);
  });

  it("is forgotten for that server only", () => {
    rememberPasskeyUse("server-a");
    rememberPasskeyUse("server-b");

    forgetPasskeyUse("server-a");

    expect(isPasskeyUseRemembered("server-a")).toBe(false);
    expect(isPasskeyUseRemembered("server-b")).toBe(true);
  });

  it("is not remembered for a server that is not known", () => {
    rememberPasskeyUse(undefined);

    expect(isPasskeyUseRemembered(undefined)).toBe(false);
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it.each(["not json", "null", "{}", '"server-a"'])(
    "starts over from a stored value of %s",
    (stored) => {
      localStorage.setItem(STORAGE_KEY, stored);
      expect(isPasskeyUseRemembered("server-a")).toBe(false);

      rememberPasskeyUse("server-a");

      expect(isPasskeyUseRemembered("server-a")).toBe(true);
    },
  );
});

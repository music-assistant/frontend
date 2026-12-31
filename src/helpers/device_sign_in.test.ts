import {
  formatDeviceCode,
  takeLinkedDeviceCode,
} from "@/helpers/device_sign_in";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

describe("the code of a device that signs in", () => {
  let originalUrl: string;

  beforeEach(() => {
    originalUrl = window.location.href;
  });

  afterEach(() => {
    window.history.replaceState({}, "", originalUrl);
  });

  it.each(["RB4CSU66", "rb4c-su66", " RB4C SU66 "])(
    "is shown in two groups (%s)",
    (code) => {
      expect(formatDeviceCode(code)).toBe("RB4C-SU66");
    },
  );

  it("is taken out of the address once, and leaves the rest of it", () => {
    window.history.replaceState(
      { position: 3 },
      "",
      "/ma/?theme=dark&user_code=RB4CSU66&remote=1#/albums?search=abba",
    );

    expect(takeLinkedDeviceCode()).toBe("RB4CSU66");
    expect(
      window.location.pathname + window.location.search + window.location.hash,
    ).toBe("/ma/?theme=dark&remote=1#/albums?search=abba");
    expect(window.history.state).toEqual({ position: 3 });
    expect(takeLinkedDeviceCode()).toBeNull();
  });
});

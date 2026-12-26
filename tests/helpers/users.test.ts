import {
  HOMEASSISTANT_SYSTEM_USER,
  isSystemUser,
  userHasPassword,
} from "@/helpers/users";
import { user } from "../fixtures/user";
import { describe, expect, it } from "vitest";

describe("isSystemUser", () => {
  it("is true for the Home Assistant system account", () => {
    expect(isSystemUser(user({ username: HOMEASSISTANT_SYSTEM_USER }))).toBe(
      true,
    );
  });

  it("is false for a regular user", () => {
    expect(isSystemUser(user({ username: "marcel" }))).toBe(false);
  });
});

describe("userHasPassword", () => {
  it.each([
    [true, true],
    [false, false],
    // a server that does not send the field
    [undefined, true],
  ])("reads has_password %s as %s", (has_password, expected) => {
    expect(userHasPassword(user({ has_password }))).toBe(expected);
  });
});

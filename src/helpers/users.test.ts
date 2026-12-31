import { UserRole } from "@/plugins/api/interfaces";
import { describe, expect, it } from "vitest";
import { user } from "../../tests/fixtures/user";
import { canLinkSignIns } from "./users";

describe("who can have a passkey and linked sign-ins", () => {
  it.each([
    [UserRole.ADMIN, true],
    [UserRole.USER, true],
    ["custom-role", true],
    [UserRole.GUEST, false],
    [UserRole.SERVICE, false],
  ])("the %s role: %s", (role, expected) => {
    expect(canLinkSignIns(user({ role }))).toBe(expected);
  });
});

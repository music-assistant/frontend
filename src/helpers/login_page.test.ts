import {
  hasSignInReturned,
  isAutoLaunchAllowed,
  isFullLoginRequested,
  preventAutoLaunch,
} from "@/helpers/login_page";
import { afterEach, describe, expect, it } from "vitest";

afterEach(() => {
  window.history.replaceState({}, "", "/");
  sessionStorage.clear();
});

describe("isFullLoginRequested", () => {
  it.each([
    { search: "?local=1", requested: true },
    { search: "?remote=1&local=1", requested: true },
    { search: "?local=0", requested: false },
    { search: "", requested: false },
  ])("is $requested for '$search'", ({ search, requested }) => {
    window.history.replaceState({}, "", `/${search}`);

    expect(isFullLoginRequested()).toBe(requested);
  });
});

describe("hasSignInReturned", () => {
  it.each([
    { search: "?code=the-token", returned: true },
    { search: "?state=x", returned: true },
    { search: "?error=access_denied", returned: true },
    { search: "?local=1", returned: false },
  ])("is $returned for '$search'", ({ search, returned }) => {
    window.history.replaceState({}, "", `/${search}`);

    expect(hasSignInReturned()).toBe(returned);
  });
});

describe("preventAutoLaunch", () => {
  it("holds for the rest of the tab", () => {
    expect(isAutoLaunchAllowed()).toBe(true);

    preventAutoLaunch();

    expect(isAutoLaunchAllowed()).toBe(false);
  });
});

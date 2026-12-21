import type { SettingsRow } from "@/components/settings/SettingsLinkRows.vue";
import { Scope } from "@/plugins/api/interfaces";
import UserProfile from "@/views/UserProfile.vue";
import { enableAutoUnmount, shallowMount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BUILTIN_ROLE_SCOPES, scopeChecker } from "../fixtures/scopes";

const { hasScope } = vi.hoisted(() => ({
  hasScope: vi.fn<(scope: Scope) => boolean>(),
}));

vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));
vi.mock("@/plugins/auth", () => ({ authManager: { hasScope } }));

enableAutoUnmount(afterEach);

function profileRows(): SettingsRow[] {
  return shallowMount(UserProfile)
    .getComponent({ name: "SettingsLinkRows" })
    .props("rows") as SettingsRow[];
}

describe("UserProfile", () => {
  beforeEach(() => {
    hasScope.mockImplementation(scopeChecker(BUILTIN_ROLE_SCOPES.user));
  });

  it("shows who is signed in, the theme and language, and the rows below them", () => {
    const wrapper = shallowMount(UserProfile);

    expect(
      wrapper
        .findAll("*")
        .map((child) => child.element.tagName.toLowerCase())
        .filter((tag) => tag.endsWith("-stub")),
    ).toEqual([
      "profile-header-stub",
      "theme-language-card-stub",
      "settings-link-rows-stub",
    ]);
  });

  it("leads to the interface, Tap & play, dashboards, this device and the security pages", () => {
    const rows = profileRows();

    expect(
      rows.map(({ key, label, description, to }) => ({
        key,
        label,
        description,
        to,
      })),
    ).toEqual([
      {
        key: "interface",
        label: "auth.profile_pages.interface",
        description: "auth.profile_pages.interface_description",
        to: { name: "profileinterface" },
      },
      {
        key: "tap_and_play",
        label: "auth.profile_pages.tap_and_play",
        description: "auth.profile_pages.tap_and_play_description",
        to: { name: "profiletapandplay" },
      },
      {
        key: "dashboards",
        label: "auth.profile_pages.dashboards",
        description: "auth.profile_pages.dashboards_description",
        to: { name: "profiledashboards" },
      },
      {
        key: "device",
        label: "auth.profile_pages.device",
        description: "auth.profile_pages.device_description",
        to: { name: "profiledevice" },
      },
      {
        key: "security",
        label: "auth.profile_pages.security",
        description: "auth.profile_pages.security_description",
        to: { name: "profilesecurity" },
      },
    ]);
  });

  it("leaves Tap & play out for a role that may not play", () => {
    hasScope.mockImplementation(scopeChecker(BUILTIN_ROLE_SCOPES.guest));

    const keys = profileRows().map(({ key }) => key);

    expect(keys).toEqual(["interface", "device", "security"]);
  });
});

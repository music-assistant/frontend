import { ProviderType } from "@/plugins/api/interfaces";
import { describe, expect, it } from "vitest";
import { providerConfig } from "../../tests/fixtures/providerConfig";
import { providerManifest } from "../../tests/fixtures/providerManifest";
import {
  hasAddableProvider,
  hasProvidersToManage,
  listedProviders,
} from "./provider_list";

const HASS_AUTH = providerManifest({
  domain: "hass_auth",
  type: ProviderType.AUTH,
  builtin: true,
  depends_on: "hass",
});
const LDAP = providerManifest({ domain: "ldap", type: ProviderType.AUTH });

const hassAuth = providerConfig({
  domain: "hass_auth",
  type: ProviderType.AUTH,
});
const hass = providerConfig({ domain: "hass", type: ProviderType.PLUGIN });
const ldap = providerConfig({ domain: "ldap", type: ProviderType.AUTH });

describe("listedProviders", () => {
  it("lists a sign-in method of the server once the provider it needs is set up", () => {
    const manifests = { hass_auth: HASS_AUTH };
    const listed = (configs = [hassAuth]) =>
      listedProviders(ProviderType.AUTH, configs, manifests, true);

    expect(listed()).toEqual([]);
    expect(listed([hassAuth, { ...hass, enabled: false }])).toEqual([]);
    expect(listed([hassAuth, hass])).toEqual([hassAuth]);
  });
});

describe("hasAddableProvider", () => {
  it("holds for a single-instance provider until it is set up", () => {
    const manifests = { ldap: LDAP };

    expect(hasAddableProvider(ProviderType.AUTH, [], manifests)).toBe(true);
    expect(hasAddableProvider(ProviderType.AUTH, [ldap], manifests)).toBe(
      false,
    );
  });

  it("does not hold for one that ships with the server", () => {
    expect(
      hasAddableProvider(ProviderType.AUTH, [], { hass_auth: HASS_AUTH }),
    ).toBe(false);
  });
});

describe("hasProvidersToManage", () => {
  it.each(
    Object.values(ProviderType).filter((type) => type !== ProviderType.AUTH),
  )(
    "always holds for the %s providers, which the Marketplace offers",
    (type) => {
      expect(hasProvidersToManage(type, [], {})).toBe(true);
    },
  );

  it("holds for the sign-in methods while there is one to list or to add", () => {
    const holds = (configs = [hassAuth], manifests = {}) =>
      hasProvidersToManage(ProviderType.AUTH, configs, manifests);

    expect(holds([], {})).toBe(false);
    expect(holds([hassAuth], { hass_auth: HASS_AUTH })).toBe(false);
    expect(holds([hassAuth, hass], { hass_auth: HASS_AUTH })).toBe(true);
    expect(holds([], { ldap: LDAP })).toBe(true);
    expect(holds([ldap], { ldap: LDAP })).toBe(true);
  });
});

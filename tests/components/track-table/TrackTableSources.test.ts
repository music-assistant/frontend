import { describe, expect, it, vi } from "vitest";

const NAMES: Record<string, string> = {
  emby: "Emby",
  qobuz: "Qobuz",
  tidal: "Tidal",
  spotify: "Spotify",
  filesystem_local: "Local disk",
};

vi.mock("@/plugins/api", () => {
  const api = {
    getProviderManifest: (domain: string) =>
      domain in NAMES ? { name: NAMES[domain] } : undefined,
    getProvider: () => undefined,
  };
  return { api, default: api, ConnectionState: {} };
});

// the real icon reaches for the theme and the provider icon cache; the column
// only needs to know which services got one
vi.mock("@/components/ProviderIcon.vue", () => ({
  default: {
    name: "ProviderIcon",
    props: { domain: String, size: Number },
    template: '<i class="provider-icon-stub" :data-domain="domain" />',
  },
}));

import TrackTableSources from "@/components/track-table/TrackTableSources.vue";
import type { ProviderMapping } from "@/plugins/api/interfaces";
import { mount } from "@vue/test-utils";
import { providerMapping } from "../../fixtures/providerMapping";

const mapping = (domain: string, overrides: Partial<ProviderMapping> = {}) =>
  providerMapping({
    provider_domain: domain,
    provider_instance: `${domain}--1`,
    ...overrides,
  });

function iconDomains(mappings: ProviderMapping[]) {
  const wrapper = mount(TrackTableSources, { props: { mappings } });
  const domains = wrapper
    .findAll(".provider-icon-stub")
    .map((icon) => icon.attributes("data-domain"));
  return { wrapper, domains };
}

describe("TrackTableSources", () => {
  it("shows an icon for every service the track is mapped to", () => {
    const { domains } = iconDomains([mapping("emby"), mapping("qobuz")]);

    expect(domains).toEqual(["emby", "qobuz"]);
  });

  it("shows a service once, however many accounts of it hold the track", () => {
    const { domains } = iconDomains([
      mapping("qobuz"),
      mapping("qobuz", { provider_instance: "qobuz--2" }),
    ]);

    expect(domains).toEqual(["qobuz"]);
  });

  it("leaves out a mapping that is not available", () => {
    const { domains } = iconDomains([
      mapping("emby", { available: false }),
      mapping("qobuz"),
    ]);

    expect(domains).toEqual(["qobuz"]);
  });

  it("is empty for a track without mappings", () => {
    const { wrapper, domains } = iconDomains([]);

    expect(domains).toEqual([]);
    expect(wrapper.text()).toBe("");
  });

  it("counts the services that do not fit and names them", () => {
    const { wrapper, domains } = iconDomains([
      mapping("emby"),
      mapping("qobuz"),
      mapping("tidal"),
      mapping("spotify"),
      mapping("filesystem_local"),
    ]);

    expect(domains).toEqual(["emby", "qobuz"]);
    const overflow = wrapper.get("[title]");
    expect(overflow.attributes("title")).toBe("Tidal, Spotify, Local disk");
    expect(overflow.get('[aria-hidden="true"]').text()).toBe("+3");
    expect(overflow.get(".sr-only").text()).toBe("Tidal, Spotify, Local disk");
  });

  it("shows three services without a count", () => {
    const { wrapper, domains } = iconDomains([
      mapping("emby"),
      mapping("qobuz"),
      mapping("tidal"),
    ]);

    expect(domains).toEqual(["emby", "qobuz", "tidal"]);
    expect(wrapper.text()).toBe("");
  });
});

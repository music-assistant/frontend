import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockMappedServices, screen } = vi.hoisted(() => ({
  mockMappedServices: vi.fn(),
  screen: { isPhone: false },
}));

vi.mock("@/plugins/breakpoint", () => ({
  isPhoneSizedScreen: () => screen.isPhone,
}));

vi.mock("@/plugins/api/helpers", () => ({
  mappedServices: mockMappedServices,
}));

// the real icon reaches for the theme and the provider icon cache; the row only
// needs to know one was rendered per service
vi.mock("@/components/ProviderIcon.vue", () => ({
  default: {
    name: "ProviderIcon",
    props: { domain: String, size: Number, hideTitle: Boolean },
    template: '<i class="provider-icon-stub" :data-domain="domain" />',
  },
}));

import DetailHeroProviders from "@/components/details/DetailHeroProviders.vue";
import type { MediaItem } from "@/plugins/api/interfaces";
import { flushPromises, mount } from "@vue/test-utils";
import { artist } from "../../fixtures/artist";

function mountProviders(
  services: Array<{ domain: string; name: string; url?: string }>,
) {
  mockMappedServices.mockReturnValue(services);
  return mount(DetailHeroProviders, {
    props: { item: artist() as MediaItem },
  });
}

describe("DetailHeroProviders", () => {
  beforeEach(() => {
    screen.isPhone = false;
  });

  it.each([1, 2])("shows %i service(s) as icons, without a name", (count) => {
    const services = [
      { domain: "tidal", name: "Tidal" },
      { domain: "qobuz", name: "Qobuz" },
    ].slice(0, count);
    const wrapper = mountProviders(services);

    expect(wrapper.findAll(".provider-icon-stub")).toHaveLength(count);
    expect(wrapper.text()).toBe("");
  });

  it("opens a service's page for the item in a new tab", () => {
    const wrapper = mountProviders([
      { domain: "tidal", name: "Tidal", url: "https://tidal.com/artist/1" },
    ]);

    const link = wrapper.get("a.detail-hero-providers__service");
    expect(link.attributes("href")).toBe("https://tidal.com/artist/1");
    expect(link.attributes("target")).toBe("_blank");
    expect(link.attributes("rel")).toBe("noopener noreferrer");
    expect(link.attributes("aria-label")).toBe("Tidal");
  });

  it("does not link a service without a web page", () => {
    const wrapper = mountProviders([{ domain: "spotify", name: "Spotify" }]);

    expect(wrapper.find("a").exists()).toBe(false);
    expect(wrapper.find(".detail-hero-providers__service").exists()).toBe(true);
  });

  it("makes a service without a web page focusable and named", () => {
    const wrapper = mountProviders([{ domain: "spotify", name: "Spotify" }]);

    const service = wrapper.get(".detail-hero-providers__service");
    expect(service.attributes("tabindex")).toBe("0");
    expect(service.attributes("role")).toBe("img");
    expect(service.attributes("aria-label")).toBe("Spotify");
  });

  it("names a service in a tooltip when its icon gets focus", async () => {
    mockMappedServices.mockReturnValue([{ domain: "tidal", name: "Tidal" }]);
    const wrapper = mount(DetailHeroProviders, {
      props: { item: artist() as MediaItem },
      attachTo: document.body,
    });

    try {
      await wrapper.get(".detail-hero-providers__service").trigger("focus");
      await flushPromises();

      expect(document.querySelector('[role="tooltip"]')?.textContent).toBe(
        "Tidal",
      );
      // the tooltip replaces the icon's own browser title
      expect(
        wrapper.findComponent({ name: "ProviderIcon" }).props("hideTitle"),
      ).toBe(true);
    } finally {
      wrapper.unmount();
    }
  });

  it("renders nothing when the item has no known services", () => {
    const wrapper = mountProviders([]);

    expect(wrapper.find(".detail-hero-providers").exists()).toBe(false);
  });

  it("leaves the services out of a phone's header", () => {
    screen.isPhone = true;
    const wrapper = mountProviders([{ domain: "tidal", name: "Tidal" }]);

    expect(wrapper.find(".provider-icon-stub").exists()).toBe(false);
  });
});

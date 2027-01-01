import DolbyAtmosLogo from "@/components/DolbyAtmosLogo.vue";
import PanelviewItem from "@/components/PanelviewItem.vue";
import { ContentType, SpatialFormat } from "@/plugins/api/interfaces";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { audioFormat } from "../fixtures/audioFormat";
import { providerMapping } from "../fixtures/providerMapping";
import { track } from "../fixtures/track";

vi.mock("@/helpers/media_item_actions", () => ({
  handleMenuBtnClick: vi.fn(),
}));
vi.mock("@/plugins/auth", () => ({
  authManager: { hasScope: () => false },
}));
vi.mock("@/plugins/breakpoint", () => ({
  getBreakpointValue: () => false,
}));
vi.mock("@/plugins/i18n", () => ({
  $t: (key: string) => key,
}));
vi.mock("@/components/QualityDetailsBtn.vue", () => ({
  iconHiRes: "",
  default: { template: "<div />" },
}));

enableAutoUnmount(afterEach);

function mountPanel(item: ReturnType<typeof track>, showTrackNumber = true) {
  return mount(PanelviewItem, {
    props: { item, isSelected: false, showActions: true, showTrackNumber },
    attachTo: document.body,
    global: {
      mocks: { $t: (key: string) => key },
      stubs: {
        EditorialMediaCard: { template: "<div><slot name='actions' /></div>" },
      },
    },
  });
}

describe("PanelviewItem", () => {
  it("shows high-resolution details when the badge receives keyboard focus", async () => {
    const wrapper = mountPanel(
      track({
        provider_mappings: [
          providerMapping({
            audio_format: audioFormat({
              content_type: ContentType.FLAC,
              sample_rate: 96000,
              bit_depth: 24,
            }),
          }),
        ],
      }),
    );

    const badge = wrapper.get('[aria-label="96kHz 24 bits"]');
    expect(badge.attributes("tabindex")).toBe("0");
    await badge.trigger("focus");
    await flushPromises();
    expect(document.querySelector('[role="tooltip"]')?.textContent).toBe(
      "96kHz 24 bits",
    );
  });

  it("does not show a high-resolution badge for standard quality", () => {
    const wrapper = mountPanel(
      track({ provider_mappings: [providerMapping()] }),
    );
    expect(wrapper.find('[role="img"]').exists()).toBe(false);
  });

  it.each([
    [SpatialFormat.DOLBY_ATMOS, true],
    [null, false],
  ])(
    "shows the Dolby Atmos mark for the spatial format %s: %s",
    (spatial_format, shown) => {
      const wrapper = mountPanel(
        track({
          provider_mappings: [
            providerMapping({ audio_format: audioFormat({ spatial_format }) }),
          ],
        }),
      );

      expect(wrapper.findComponent(DolbyAtmosLogo).exists()).toBe(shown);
      expect(wrapper.find('img[alt="Dolby Atmos"]').exists()).toBe(shown);
    },
  );

  it("shows the disc and track number or the playlist position", async () => {
    const wrapper = mountPanel(
      track({ disc_number: 2, track_number: 7, position: 13 }),
    );
    expect(wrapper.text()).toContain("2/7");

    await wrapper.setProps({ showTrackNumber: false });
    expect(wrapper.text()).toContain("13");
    expect(wrapper.text()).not.toContain("2/7");
  });
});

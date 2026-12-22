import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import DSPDelay from "@/components/dsp/DSPDelay.vue";
import { channelsForLayout } from "@/helpers/dspChannels";
import { DSPFilterType, type DelayFilter } from "@/plugins/api/interfaces";

describe("DSPDelay", () => {
  it("shows the back pair on 4.0 and treats a missing distances map as zero", () => {
    const wrapper = mount(DSPDelay, {
      props: {
        modelValue: {
          type: DSPFilterType.DELAY,
          enabled: true,
        } as DelayFilter,
        layoutChannels: channelsForLayout("4.0"),
      },
      global: {
        stubs: { DSPHelp: true },
        mocks: { $t: (key: string) => key },
      },
    });

    expect(wrapper.text()).toContain("settings.dsp.channels.BL");
    expect(wrapper.text()).toContain("settings.dsp.channels.BR");
    expect(wrapper.text()).not.toContain("settings.dsp.channels.FC");
  });

  it("keeps a stored centre distance visible after the layout shrinks to 4.0", () => {
    const wrapper = mount(DSPDelay, {
      props: {
        modelValue: {
          type: DSPFilterType.DELAY,
          enabled: true,
          distances: { FC: 1.5 },
        } as DelayFilter,
        layoutChannels: channelsForLayout("4.0"),
      },
      global: {
        stubs: { DSPHelp: true },
        mocks: { $t: (key: string) => key },
      },
    });

    expect(wrapper.text()).toContain("settings.dsp.channels.FC");
  });
});

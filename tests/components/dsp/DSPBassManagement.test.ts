import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import DSPBassManagement from "@/components/dsp/DSPBassManagement.vue";
import DSPSlider from "@/components/dsp/DSPSlider.vue";
import {
  DSPFilterType,
  type BassManagementFilter,
} from "@/plugins/api/interfaces";

describe("DSPBassManagement", () => {
  it("lets LFE gain reach the model minimum of -60 dB", async () => {
    const filter: BassManagementFilter = {
      type: DSPFilterType.BASS_MANAGEMENT,
      enabled: true,
      frequency: 80,
      lfe_gain: 0,
    };
    const wrapper = mount(DSPBassManagement, {
      props: { modelValue: filter },
      global: {
        stubs: { DSPHelp: true },
        mocks: { $t: (key: string) => key },
      },
    });

    const gain = wrapper.findAllComponents(DSPSlider)[1];
    expect(gain.props("type")).toMatchObject({ min: -60, max: 12 });

    await gain.get("input").setValue("-20");
    expect(wrapper.props("modelValue").lfe_gain).toBe(-20);
  });
});

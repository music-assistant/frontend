import CrossfadeIcon from "@/layouts/default/PlayerOSD/PlayerControlBtn/CrossfadeIcon.vue";
import ShuffleIcon from "@/layouts/default/PlayerOSD/PlayerControlBtn/ShuffleIcon.vue";
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";

// the sparkle is the only filled shape in these outlined icons
const SPARKLE = 'path[fill="currentColor"]';

describe.each([
  ["crossfade", CrossfadeIcon],
  ["shuffle", ShuffleIcon],
])("%s icon", (_name, icon) => {
  it("shows a sparkle in smart mode only", async () => {
    const wrapper = mount(icon, { props: { smart: true } });
    expect(wrapper.findAll(SPARKLE)).toHaveLength(1);

    await wrapper.setProps({ smart: false });
    expect(wrapper.find(SPARKLE).exists()).toBe(false);
  });
});

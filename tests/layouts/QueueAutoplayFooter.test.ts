import QueueAutoplayFooter from "@/layouts/default/PlayerOSD/QueueAutoplayFooter.vue";
import UnavailableControlButton from "@/layouts/default/PlayerOSD/UnavailableControlButton.vue";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";

const autoplayApplicable = ref(true);
const autoplayEnabled = ref(false);
const repeatLocked = ref(false);
const setAutoplay = vi.fn();

vi.mock("@/layouts/default/PlayerOSD/useQueueModes", () => ({
  useQueueModes: () => ({
    autoplayApplicable,
    autoplayEnabled,
    repeatLocked,
    setAutoplay,
  }),
}));

enableAutoUnmount(afterEach);

function mountFooter(hasAutoplayItems = false) {
  return mount(QueueAutoplayFooter, { props: { hasAutoplayItems } });
}

describe("QueueAutoplayFooter", () => {
  beforeEach(() => {
    autoplayApplicable.value = true;
    autoplayEnabled.value = false;
    repeatLocked.value = false;
    setAutoplay.mockClear();
  });

  it("says playback stops at the end while Autoplay is off", () => {
    const wrapper = mountFooter();

    expect(wrapper.text()).toContain(
      "Autoplay is off: playback stops when the queue ends.",
    );
    expect(wrapper.get('[role="switch"]').attributes("aria-checked")).toBe(
      "false",
    );
  });

  it("turns Autoplay on from its switch", async () => {
    const wrapper = mountFooter();

    await wrapper.get('[role="switch"]').trigger("click");

    expect(setAutoplay).toHaveBeenCalledWith(true);
  });

  it("says Autoplay keeps playing while it has added nothing yet", () => {
    autoplayEnabled.value = true;

    const wrapper = mountFooter();

    expect(wrapper.text()).toContain(
      "Autoplay keeps playing after your queue ends.",
    );
    expect(wrapper.get('[role="switch"]').attributes("aria-checked")).toBe(
      "true",
    );
  });

  it("leaves the end to the Autoplay section once it holds items", () => {
    autoplayEnabled.value = true;

    expect(mountFooter(true).html()).toBe("<!--v-if-->");
  });

  it("explains the disabled switch while repeat is on", () => {
    autoplayEnabled.value = true;
    repeatLocked.value = true;

    const wrapper = mountFooter(true);

    expect(wrapper.text()).toContain(
      "Autoplay has been automatically turned off because repeat is on",
    );
    expect(wrapper.findComponent(UnavailableControlButton).exists()).toBe(true);
  });

  it("stays hidden where Autoplay does not apply", () => {
    autoplayApplicable.value = false;

    expect(mountFooter().html()).toBe("<!--v-if-->");
  });
});

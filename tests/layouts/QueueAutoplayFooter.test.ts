import QueueAutoplayFooter from "@/layouts/default/PlayerOSD/QueueAutoplayFooter.vue";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";

const autoplayApplicable = ref(true);
const autoplayEnabled = ref(false);
const repeatLocked = ref(false);

vi.mock("@/layouts/default/PlayerOSD/useQueueModes", () => ({
  useQueueModes: () => ({
    autoplayApplicable,
    autoplayEnabled,
    repeatLocked,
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
  });

  it("says playback stops at the end while Autoplay is off", () => {
    const wrapper = mountFooter();

    expect(wrapper.text()).toContain(
      "Autoplay is off: playback stops when the queue ends.",
    );
  });

  it("leaves turning Autoplay on or off to the header", () => {
    expect(mountFooter().find('[role="switch"]').exists()).toBe(false);
  });

  it("says Autoplay keeps playing while it has added nothing yet", () => {
    autoplayEnabled.value = true;

    const wrapper = mountFooter();

    expect(wrapper.text()).toContain(
      "Autoplay keeps playing after your queue ends.",
    );
  });

  it("leaves the end to the Autoplay section once it holds items", () => {
    autoplayEnabled.value = true;

    expect(mountFooter(true).html()).toBe("<!--v-if-->");
  });

  it("explains that repeat keeps Autoplay off", () => {
    autoplayEnabled.value = true;
    repeatLocked.value = true;

    const wrapper = mountFooter(true);

    expect(wrapper.text()).toContain(
      "Autoplay has been automatically turned off because repeat is on",
    );
  });

  it("stays hidden where Autoplay does not apply", () => {
    autoplayApplicable.value = false;

    expect(mountFooter().html()).toBe("<!--v-if-->");
  });
});

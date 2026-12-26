import PartyTokensBadge from "@/components/party/PartyTokensBadge.vue";
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";

// the Tailwind variant for the phone breakpoint, matching the badge's scoped
// @media (max-width: 768px) rules
const PHONE_VARIANT = "[@media(max-width:768px)]";

function mountBadge(countdown: string) {
  return mount(PartyTokensBadge, {
    props: {
      tokens: 1,
      maxTokens: 3,
      countdown,
      label: "Boost available",
      color: "#FF5722",
      icon: "boost",
    },
  });
}

// happy-dom does no layout, so these pin the utilities the phone layout is
// built from; what they hide was checked in a real browser
describe("PartyTokensBadge on phones", () => {
  it("drops its label", () => {
    const wrapper = mountBadge("");

    expect(wrapper.get(".badge-label").classes()).toContain(
      `${PHONE_VARIANT}:hidden`,
    );
  });

  it("hides the frame next to the count when it would be left empty", () => {
    const wrapper = mountBadge("");

    expect(wrapper.get(".badge-right").classes()).toContain(
      `${PHONE_VARIANT}:hidden`,
    );
  });

  it("keeps the frame while it shows a countdown", () => {
    const wrapper = mountBadge("1:23");

    expect(wrapper.get(".badge-right").classes()).not.toContain(
      `${PHONE_VARIANT}:hidden`,
    );
    expect(wrapper.get(".badge-countdown").text()).toBe("1:23");
  });

  it("drops the countdown separator once there is no label to separate it from", () => {
    const countdown = mountBadge("1:23").get(".badge-countdown");

    expect(countdown.classes()).toEqual(
      expect.arrayContaining([
        `${PHONE_VARIANT}:border-l-0`,
        `${PHONE_VARIANT}:pl-0`,
      ]),
    );
  });
});

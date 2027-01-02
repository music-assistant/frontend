import RcAppHandover from "@/components/room-correction/RcAppHandover.vue";
import type { DeviceType } from "@/helpers/device";
import { i18n } from "@/plugins/i18n";
import { store } from "@/plugins/store";
import { mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/helpers/qr", () => ({ renderQrCode: vi.fn() }));

const { deviceType: realDeviceType } = store;
afterEach(() => {
  store.deviceType = realDeviceType;
});

function mountCard(deviceType: DeviceType) {
  store.deviceType = deviceType;
  return mount(RcAppHandover, {
    props: { playerId: "player-1" },
    global: { plugins: [i18n] },
  });
}

describe("RcAppHandover", () => {
  it("opens the app on this phone instead of showing a QR code", () => {
    const wrapper = mountCard("phone");

    const open = wrapper
      .findAll("a")
      .find((link) => link.text() === "Open in the app");
    expect(wrapper.find("canvas").exists()).toBe(false);
    expect(open?.attributes("href")).toBe(
      "musicassistant://app/room-correction?player_id=player-1",
    );
  });

  it("points a phone whose app cannot measure yet to the docs", () => {
    const wrapper = mountCard("phone");

    const docs = wrapper
      .findAll("a")
      .find((link) => link.text() === "See how to get one that can.");
    expect(wrapper.text()).toContain(
      "Nothing opens when you tap? Your version of the app cannot measure yet.",
    );
    expect(docs?.attributes("href")).toBe(
      "https://music-assistant.io/room-correction/#what-is-needed",
    );
  });

  it.each(["desktop", "tablet"] as const)(
    "shows a %s the code to scan with a phone",
    (deviceType) => {
      const wrapper = mountCard(deviceType);

      expect(wrapper.find("canvas").exists()).toBe(true);
      expect(wrapper.text()).not.toContain("Open in the app");
      expect(wrapper.text()).toContain("Nothing opens when you scan?");
    },
  );
});

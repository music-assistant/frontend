import RcAppHandover from "@/components/room-correction/RcAppHandover.vue";
import type { DeviceType } from "@/helpers/device";
import { i18n } from "@/plugins/i18n";
import { companionMode } from "@/plugins/companion";
import { store } from "@/plugins/store";
import { mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/helpers/qr", () => ({ renderQrCode: vi.fn() }));

const { deviceType: realDeviceType } = store;
afterEach(() => {
  store.deviceType = realDeviceType;
  companionMode.value = false;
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

  it.each(["desktop", "tablet"] as const)(
    "shows a %s the code to scan with a phone",
    (deviceType) => {
      const wrapper = mountCard(deviceType);

      expect(wrapper.find("canvas").exists()).toBe(true);
      expect(wrapper.text()).not.toContain("Open in the app");
    },
  );

  it("points to the desktop app for a microphone at the computer", () => {
    const wrapper = mountCard("desktop");

    const docs = wrapper
      .findAll("a")
      .find((link) => link.text() === "Music Assistant desktop app");
    expect(docs?.attributes("href")).toBe(
      "https://music-assistant.io/companion-app/",
    );
  });

  it("does not point to the desktop app from inside it", () => {
    companionMode.value = true;

    expect(mountCard("desktop").text()).not.toContain("desktop app");
  });
});

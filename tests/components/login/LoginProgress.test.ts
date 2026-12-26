import LoginProgress from "@/components/login/LoginProgress.vue";
import { mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import { buttonWithText, withFallbackTexts } from "./helpers";

vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useI18n: () => ({ t: (_key: string, fallback: string) => fallback }),
}));

function mountProgress(step: "auto-connect" | "connecting" | "reconnecting") {
  return mount(LoginProgress, {
    props: { step, statusMessage: "Checking local server..." },
    global: withFallbackTexts,
  });
}

describe("LoginProgress", () => {
  it("shows only the status while it looks for a server", () => {
    const wrapper = mountProgress("auto-connect");

    expect(wrapper.text()).toBe("Checking local server...");
    expect(wrapper.find("button").exists()).toBe(false);
  });

  it("can be cancelled while it connects", async () => {
    const wrapper = mountProgress("connecting");

    expect(wrapper.text()).toContain("Connecting...");
    expect(wrapper.text()).toContain("Checking local server...");
    await buttonWithText(wrapper, "Cancel")!.trigger("click");

    expect(wrapper.emitted("cancel")).toHaveLength(1);
  });

  it("has a text of its own for a reconnect", () => {
    const wrapper = mountProgress("reconnecting");

    expect(wrapper.text()).toContain(
      "Attempting to reconnect to the server...",
    );
    expect(wrapper.text()).not.toContain("Checking local server...");
    expect(wrapper.find("button").exists()).toBe(false);
  });
});

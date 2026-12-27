import LoginGuestEnded from "@/components/login/LoginGuestEnded.vue";
import type { GuestSessionKind } from "@/helpers/guest_session";
import { mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import { buttonWithText, withFallbackTexts } from "./helpers";

vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));
vi.mock("vue-i18n", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useI18n: () => ({ t: (_key: string, fallback: string) => fallback }),
}));

function mountEnded(kind: GuestSessionKind) {
  return mount(LoginGuestEnded, {
    props: { kind },
    global: withFallbackTexts,
  });
}

describe("LoginGuestEnded", () => {
  it.each([
    ["party", "Your party session has ended", "party link"],
    ["music_quiz", "Your quiz session has ended", "quiz link"],
    ["dashboard", "This dashboard session has ended", "Cast the dashboard"],
  ] as const)("says what ended for %s", (kind, title, message) => {
    const text = mountEnded(kind).text();

    expect(text).toContain(title);
    expect(text).toContain(message);
  });

  it("lets a guest scan a code or go on to the app", async () => {
    const wrapper = mountEnded("party");

    await buttonWithText(wrapper, "Scan QR Code")!.trigger("click");
    await buttonWithText(wrapper, "Continue to Music Assistant")!.trigger(
      "click",
    );

    expect(wrapper.emitted("scanQr")).toHaveLength(1);
    expect(wrapper.emitted("dismiss")).toHaveLength(1);
  });

  it("has no code to scan for a dashboard", () => {
    expect(
      buttonWithText(mountEnded("dashboard"), "Scan QR Code"),
    ).toBeUndefined();
  });
});

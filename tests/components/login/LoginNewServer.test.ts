import LoginNewServer from "@/components/login/LoginNewServer.vue";
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { buttonWithText, withFallbackTexts } from "./helpers";

function mountNewServer(serverName: string | null = "Test server") {
  return mount(LoginNewServer, {
    props: { serverName, remoteId: "ABCDEFGH1234512345ABCDEFGH" },
    global: withFallbackTexts,
  });
}

describe("LoginNewServer", () => {
  it.each(["Test server", null])(
    "shows the formatted remote ID of a server named %s",
    (serverName) => {
      const wrapper = mountNewServer(serverName);

      expect(wrapper.text()).toContain(serverName ?? "");
      expect(wrapper.text()).not.toContain("null");
      expect(wrapper.get('[data-testid="new-server-remote-id"]').text()).toBe(
        "ABCDEFGH-12345-12345-ABCDEFGH",
      );
    },
  );

  it("lets the user go on to the sign-in or to another server", async () => {
    const wrapper = mountNewServer();

    await buttonWithText(wrapper, "Continue to sign in")!.trigger("click");
    await buttonWithText(wrapper, "Use different server")!.trigger("click");

    expect(wrapper.emitted("continue")).toHaveLength(1);
    expect(wrapper.emitted("back")).toHaveLength(1);
  });
});

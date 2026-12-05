import UnsupportedCpuBanner from "@/components/UnsupportedCpuBanner.vue";
import type { ServerInfoMessage } from "@/plugins/api/interfaces";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Ref } from "vue";

const { apiMock } = vi.hoisted(() => ({
  apiMock: {
    // replaced with a real ref by the api mock factory below
    serverInfo: { value: undefined } as Ref<ServerInfoMessage | undefined>,
  },
}));

vi.mock("@/plugins/api", async () => {
  const { ref } = await vi.importActual<typeof import("vue")>("vue");
  apiMock.serverInfo = ref<ServerInfoMessage | undefined>(undefined);
  return { api: apiMock, default: apiMock };
});

vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));

enableAutoUnmount(afterEach);

function serverInfo(unsupported_cpu?: boolean): ServerInfoMessage {
  return { server_id: "server-1", unsupported_cpu } as ServerInfoMessage;
}

describe("UnsupportedCpuBanner", () => {
  it("shows the banner on an unsupported CPU", () => {
    apiMock.serverInfo.value = serverInfo(true);

    const wrapper = mount(UnsupportedCpuBanner);

    expect(wrapper.text()).toContain("settings.unsupported_cpu_title");
    expect(wrapper.get("p").text()).toBe(
      "settings.unsupported_cpu_description",
    );
  });

  it.each([serverInfo(false), serverInfo(undefined), undefined])(
    "stays hidden for server info %o",
    (info) => {
      apiMock.serverInfo.value = info;

      const wrapper = mount(UnsupportedCpuBanner);

      expect(wrapper.text()).toBe("");
    },
  );
});

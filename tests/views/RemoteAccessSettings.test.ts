import SettingsPageHeader from "@/components/settings/SettingsPageHeader.vue";
import { Switch } from "@/components/ui/switch";
import { copyToClipboard } from "@/helpers/utils";
import { flushPromises, shallowMount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MusicAssistantApi } from "@/plugins/api";
import type { RemoteAccessInfo } from "@/plugins/api/interfaces";
import RemoteAccessSettings from "@/views/settings/RemoteAccessSettings.vue";

const { apiMock, qrMock, toastMock } = vi.hoisted(() => ({
  apiMock: {
    getRemoteAccessInfo: vi.fn<MusicAssistantApi["getRemoteAccessInfo"]>(),
    configureRemoteAccess: vi.fn<MusicAssistantApi["configureRemoteAccess"]>(),
  },
  qrMock: {
    toDataURL: vi.fn().mockResolvedValue("data:image/png;base64,qr"),
  },
  toastMock: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

vi.mock("@/plugins/api", () => ({
  api: apiMock,
  default: apiMock,
}));

vi.mock("@/helpers/utils", () => ({
  copyToClipboard: vi.fn(),
}));

vi.mock("qrcode", () => ({
  default: qrMock,
}));

vi.mock("vue-sonner", () => ({
  toast: toastMock,
}));

vi.mock("vue-i18n", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-i18n")>();
  return {
    ...actual,
    useI18n: () => ({
      t: (key: string) => key,
    }),
  };
});

function remoteAccessInfo(): RemoteAccessInfo {
  return {
    enabled: true,
    running: true,
    connected: true,
    remote_id: "abcdefgh12345678901234ab",
    using_ha_cloud: true,
    signaling_url: "https://signaling.example.com",
  };
}

function mountView() {
  return shallowMount(RemoteAccessSettings, {
    global: {
      mocks: {
        $t: (key: string) => key,
      },
      stubs: {
        RemoteAccessSharing: false,
        RemoteAccessStatus: false,
      },
      renderStubDefaultSlot: true,
    },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  apiMock.getRemoteAccessInfo.mockResolvedValue(remoteAccessInfo());
  qrMock.toDataURL.mockResolvedValue("data:image/png;base64,qr");
  // flushPromises() resolves on setImmediate, so that one has to stay real.
  // The status poll is what these tests drive.
  vi.useFakeTimers({
    toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"],
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("RemoteAccessSettings status poll", () => {
  it("heads the page with the header of remote access, which the explanation leaves to it", async () => {
    const wrapper = shallowMount(RemoteAccessSettings, {
      global: {
        mocks: { $t: (key: string) => key },
        // the explanation sits in the slots of the cards
        renderStubDefaultSlot: true,
      },
    });
    await flushPromises();

    expect(wrapper.getComponent(SettingsPageHeader).props("page")).toBe(
      "remote_access",
    );
    expect(wrapper.text()).toContain(
      "settings.remote_access_explanation_intro",
    );
    expect(wrapper.text()).not.toContain("settings.remote_access_title");
    wrapper.unmount();
  });

  it("polls the remote access status every five seconds until the page is closed", async () => {
    const wrapper = mountView();
    await flushPromises();

    expect(apiMock.getRemoteAccessInfo).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(5000);
    expect(apiMock.getRemoteAccessInfo).toHaveBeenCalledTimes(2);

    wrapper.unmount();
    await vi.advanceTimersByTimeAsync(15_000);

    expect(apiMock.getRemoteAccessInfo).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("arms no poll when the page is closed while the first status load is in flight", async () => {
    let deliverInfo: (info: RemoteAccessInfo) => void = () => {};
    apiMock.getRemoteAccessInfo.mockReturnValueOnce(
      new Promise<RemoteAccessInfo>((resolve) => {
        deliverInfo = resolve;
      }),
    );
    const wrapper = mountView();

    wrapper.unmount();
    deliverInfo(remoteAccessInfo());
    await flushPromises();
    await vi.advanceTimersByTimeAsync(15_000);

    // a leaked poll keeps asking the server for status for the rest of the
    // session
    expect(apiMock.getRemoteAccessInfo).toHaveBeenCalledTimes(1);
    // an interval survives being advanced past, so a count of zero is what
    // rules one out
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("RemoteAccessSettings controls", () => {
  it("disables the switch while updating and shows the returned status", async () => {
    let finishUpdate: (info: RemoteAccessInfo) => void = () => {};
    apiMock.configureRemoteAccess.mockReturnValueOnce(
      new Promise<RemoteAccessInfo>((resolve) => {
        finishUpdate = resolve;
      }),
    );
    const wrapper = mountView();
    await flushPromises();

    const toggle = wrapper.getComponent(Switch);
    toggle.vm.$emit("update:modelValue", false);
    await wrapper.vm.$nextTick();
    expect(apiMock.configureRemoteAccess).toHaveBeenCalledOnce();
    expect(apiMock.configureRemoteAccess).toHaveBeenCalledWith(false);
    expect(toggle.props("disabled")).toBe(true);

    finishUpdate({ ...remoteAccessInfo(), enabled: false });
    await flushPromises();
    expect(toggle.props("disabled")).toBe(false);
    expect(toggle.props("modelValue")).toBe(false);
    expect(wrapper.text()).toContain("settings.remote_access_disabled");
    expect(wrapper.text()).not.toContain("settings.remote_access_your_id");
    expect(toastMock.success).toHaveBeenCalledWith(
      "settings.remote_access_disabled_success",
    );
    wrapper.unmount();
  });

  it("keeps the previous status and reports a failed update", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    apiMock.configureRemoteAccess.mockRejectedValueOnce(new Error("offline"));
    const wrapper = mountView();
    await flushPromises();

    wrapper.getComponent(Switch).vm.$emit("update:modelValue", false);
    await flushPromises();
    expect(wrapper.getComponent(Switch).props("modelValue")).toBe(true);
    expect(wrapper.getComponent(Switch).props("disabled")).toBe(false);
    expect(toastMock.error).toHaveBeenCalledWith(
      "settings.remote_access_error_toggle",
    );
    wrapper.unmount();
    vi.restoreAllMocks();
  });

  it("copies the formatted ID and generates a QR code from the same ID", async () => {
    vi.mocked(copyToClipboard).mockResolvedValueOnce(true);
    const wrapper = mountView();
    await flushPromises();

    expect(qrMock.toDataURL).toHaveBeenCalledWith(
      "https://app.music-assistant.io/?remote_id=abcdefgh12345678901234ab",
      expect.objectContaining({ width: 200 }),
    );
    await wrapper
      .get('[aria-label="settings.remote_access_copy_id"]')
      .trigger("click");
    await flushPromises();
    expect(copyToClipboard).toHaveBeenCalledWith("ABCDEFGH-12345-67890-1234AB");
    expect(toastMock.success).toHaveBeenCalledWith(
      "settings.remote_access_id_copied",
    );
    wrapper.unmount();
  });

  it("updates the sharing cards when polling returns a different ID", async () => {
    const newId = "ijklmnop12345678901234cd";
    apiMock.getRemoteAccessInfo
      .mockResolvedValueOnce(remoteAccessInfo())
      .mockResolvedValueOnce({ ...remoteAccessInfo(), remote_id: newId });
    vi.mocked(copyToClipboard).mockResolvedValueOnce(true);
    const wrapper = mountView();
    await flushPromises();
    await vi.advanceTimersByTimeAsync(5000);
    await flushPromises();

    expect(qrMock.toDataURL).toHaveBeenLastCalledWith(
      `https://app.music-assistant.io/?remote_id=${newId}`,
      expect.objectContaining({ width: 200 }),
    );
    await wrapper
      .get('[aria-label="settings.remote_access_copy_id"]')
      .trigger("click");
    await flushPromises();
    expect(copyToClipboard).toHaveBeenCalledWith("IJKLMNOP-12345-67890-1234CD");
    wrapper.unmount();
  });

  it("reports a failed attempt to copy the ID", async () => {
    vi.mocked(copyToClipboard).mockResolvedValueOnce(false);
    const wrapper = mountView();
    await flushPromises();

    await wrapper
      .get('[aria-label="settings.remote_access_copy_id"]')
      .trigger("click");
    await flushPromises();
    expect(toastMock.error).toHaveBeenCalledWith(
      "settings.remote_access_error_copy",
    );
    wrapper.unmount();
  });

  it("shows an error when the initial status cannot be loaded", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    apiMock.getRemoteAccessInfo.mockRejectedValueOnce(new Error("offline"));
    const wrapper = mountView();
    await flushPromises();

    expect(wrapper.text()).toContain("settings.remote_access_error_loading");
    expect(toastMock.error).toHaveBeenCalledWith(
      "settings.remote_access_error_loading",
    );
    wrapper.unmount();
    vi.restoreAllMocks();
  });
});

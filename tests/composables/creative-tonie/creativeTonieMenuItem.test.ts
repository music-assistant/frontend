import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  MediaType,
  type MediaItemTypeOrItemMapping,
} from "@/plugins/api/interfaces";

const { sendCommand, subscribe, hasScope, enabledPlugins } = vi.hoisted(() => ({
  sendCommand: vi.fn(),
  subscribe: vi.fn(() => vi.fn()),
  hasScope: vi.fn(() => true),
  enabledPlugins: new Set<string>(["creative_tonie"]),
}));

vi.mock("@/plugins/api", () => ({ default: { sendCommand, subscribe } }));
vi.mock("@/plugins/auth", () => ({ authManager: { hasScope } }));
vi.mock("@/plugins/store", () => ({ store: { enabledPlugins } }));
vi.mock("@/plugins/router", () => ({ default: { push: vi.fn() } }));
vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));
vi.mock("vue-sonner", () => ({
  toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() },
}));

let creativeTonieMenuItem: typeof import("@/composables/creative-tonie/creativeTonieMenuItem").creativeTonieMenuItem;

function item(media_type: MediaType): MediaItemTypeOrItemMapping {
  return {
    media_type,
    uri: `library://${media_type}/1`,
  } as MediaItemTypeOrItemMapping;
}

describe("creativeTonieMenuItem", () => {
  beforeEach(async () => {
    // the tonies are kept by the module once loaded: every test starts afresh
    vi.resetModules();
    ({ creativeTonieMenuItem } =
      await import("@/composables/creative-tonie/creativeTonieMenuItem"));
    sendCommand.mockReset();
    sendCommand.mockResolvedValue({
      active: "h1/t1",
      tonies: [{ key: "h1/t1", name: "Lion" }],
    });
    hasScope.mockReturnValue(true);
    enabledPlugins.add("creative_tonie");
  });

  it.each([
    MediaType.ALBUM,
    MediaType.ARTIST,
    MediaType.PLAYLIST,
    MediaType.TRACK,
  ])("offers the tonies for a %s", async (mediaType) => {
    const entry = await creativeTonieMenuItem([item(mediaType)]);

    expect(entry?.label).toBe("providers.creative_tonie.context.add");
    expect(entry?.subItems?.map((sub) => sub.text)).toEqual(["Lion"]);
  });

  it("asks the server for the tonies only once", async () => {
    await creativeTonieMenuItem([item(MediaType.ALBUM)]);
    await creativeTonieMenuItem([item(MediaType.TRACK)]);

    expect(sendCommand).toHaveBeenCalledTimes(1);
    expect(subscribe).toHaveBeenCalled();
  });

  it("is left out for other media types", async () => {
    expect(
      await creativeTonieMenuItem([item(MediaType.RADIO)]),
    ).toBeUndefined();
    expect(sendCommand).not.toHaveBeenCalled();
  });

  it("is left out while the plugin is not loaded", async () => {
    enabledPlugins.delete("creative_tonie");
    expect(
      await creativeTonieMenuItem([item(MediaType.ALBUM)]),
    ).toBeUndefined();
  });

  it("is left out when the server does not answer", async () => {
    sendCommand.mockRejectedValue(new Error("unavailable"));
    expect(
      await creativeTonieMenuItem([item(MediaType.ALBUM)]),
    ).toBeUndefined();
  });
});

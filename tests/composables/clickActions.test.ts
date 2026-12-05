import { Scope } from "@/plugins/api/interfaces";
import { flushPromises } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { podcastEpisode } from "../fixtures/podcastEpisode";
import { track } from "../fixtures/track";

const { apiMock, hasScope } = vi.hoisted(() => ({
  apiMock: {
    getCoreConfigValue: vi.fn(),
    coreConfigVersion: undefined as unknown as { value: number },
  },
  hasScope: vi.fn<(scope: Scope) => boolean>(),
}));

vi.mock("@/plugins/api", () => ({ api: apiMock, default: apiMock }));
vi.mock("@/plugins/auth", () => ({ authManager: { hasScope } }));

// the click actions are module state, so every test starts from a fresh module
const loadModule = async () => {
  vi.resetModules();
  return import("@/composables/clickActions");
};

const settings =
  (action: string, playKey = "default_click_action_track") =>
  (_domain: string, key: string) =>
    Promise.resolve(key === playKey ? action : "browse");

beforeEach(() => {
  vi.clearAllMocks();
  apiMock.coreConfigVersion = ref(0);
  hasScope.mockReturnValue(true);
});

describe("clickPlaysItem", () => {
  it("is true for a track whose click-action is 'play'", async () => {
    apiMock.getCoreConfigValue.mockImplementation(settings("play"));
    const { clickPlaysItem } = await loadModule();

    clickPlaysItem(track());
    await flushPromises();

    expect(clickPlaysItem(track())).toBe(true);
  });

  it("is true for a podcast episode whose click-action is 'play'", async () => {
    apiMock.getCoreConfigValue.mockImplementation(
      settings("play", "default_click_action_podcast_episode"),
    );
    const { clickPlaysItem } = await loadModule();

    clickPlaysItem(podcastEpisode());
    await flushPromises();

    expect(clickPlaysItem(podcastEpisode())).toBe(true);
    expect(clickPlaysItem(track())).toBe(false);
  });

  it("is false when the click-action is 'browse'", async () => {
    apiMock.getCoreConfigValue.mockImplementation(settings("browse"));
    const { clickPlaysItem } = await loadModule();

    clickPlaysItem(track());
    await flushPromises();

    expect(clickPlaysItem(track())).toBe(false);
  });

  it("is false for a role that may not read the core settings", async () => {
    hasScope.mockImplementation((scope) => scope !== Scope.CONFIG_CORE_READ);
    apiMock.getCoreConfigValue.mockImplementation(settings("play"));
    const { clickPlaysItem } = await loadModule();

    clickPlaysItem(track());
    await flushPromises();

    expect(clickPlaysItem(track())).toBe(false);
    expect(apiMock.getCoreConfigValue).not.toHaveBeenCalled();
  });

  it("reads the settings again once the core config may have changed", async () => {
    apiMock.getCoreConfigValue.mockImplementation(settings("browse"));
    const { clickPlaysItem } = await loadModule();
    clickPlaysItem(track());
    await flushPromises();

    apiMock.getCoreConfigValue.mockImplementation(settings("play"));
    apiMock.coreConfigVersion.value++;
    await flushPromises();

    expect(clickPlaysItem(track())).toBe(true);
  });
});

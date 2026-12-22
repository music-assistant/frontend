import { ApiCommandError } from "@/plugins/api/errors";
import { Scope } from "@/plugins/api/interfaces";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readGenreTagsAsIs } from "@/composables/useGenreTagsAsIs";

const { apiMock, hasScopeMock, ConnectionLostError } = vi.hoisted(() => ({
  apiMock: { getCoreConfigValue: vi.fn() },
  hasScopeMock: vi.fn(),
  ConnectionLostError: class extends Error {},
}));

vi.mock("@/plugins/api", () => ({
  api: apiMock,
  default: apiMock,
  ConnectionLostError,
}));
vi.mock("@/plugins/auth", () => ({
  authManager: { hasScope: hasScopeMock },
}));

const ERROR_CODE = 1;

describe("readGenreTagsAsIs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hasScopeMock.mockReturnValue(true);
  });

  it("does not ask the server without the scope to read core config", async () => {
    hasScopeMock.mockReturnValue(false);

    expect(await readGenreTagsAsIs()).toBe(false);
    expect(hasScopeMock).toHaveBeenCalledWith(Scope.CONFIG_CORE_READ);
    expect(apiMock.getCoreConfigValue).not.toHaveBeenCalled();
  });

  it("reads the music core setting", async () => {
    apiMock.getCoreConfigValue.mockResolvedValue(true);

    expect(await readGenreTagsAsIs()).toBe(true);
    expect(apiMock.getCoreConfigValue).toHaveBeenCalledWith(
      "music",
      "use_genre_tags_as_is",
    );
  });

  it.each([
    ["the server refuses the read", new ApiCommandError("denied", ERROR_CODE)],
    ["the connection drops", new ConnectionLostError()],
  ])("falls back to false when %s", async (_case, failure) => {
    apiMock.getCoreConfigValue.mockRejectedValueOnce(failure);

    expect(await readGenreTagsAsIs()).toBe(false);
  });

  it("does not swallow an unexpected error", async () => {
    const failure = new TypeError("broken");
    apiMock.getCoreConfigValue.mockRejectedValueOnce(failure);

    await expect(readGenreTagsAsIs()).rejects.toBe(failure);
  });
});

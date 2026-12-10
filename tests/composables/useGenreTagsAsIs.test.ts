import { ApiCommandError } from "@/plugins/api/errors";
import { Scope } from "@/plugins/api/interfaces";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readGenreTagsAsIs } from "@/composables/useGenreTagsAsIs";

const { apiMock, hasScopeMock } = vi.hoisted(() => ({
  apiMock: { getCoreConfigValue: vi.fn() },
  hasScopeMock: vi.fn(),
}));

vi.mock("@/plugins/api", () => ({ api: apiMock, default: apiMock }));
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

  it("does not swallow a failing read", async () => {
    const failure = new ApiCommandError("denied", ERROR_CODE);
    apiMock.getCoreConfigValue.mockRejectedValueOnce(failure);

    await expect(readGenreTagsAsIs()).rejects.toBe(failure);
  });
});

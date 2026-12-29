import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }));

vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));
vi.mock("vue-sonner", () => ({ toast: { error: toastError } }));

import { playMedia } from "@/helpers/play_media";
import { api, ApiCommandError, ConnectionLostError } from "@/plugins/api";
import { QueueOption } from "@/plugins/api/interfaces";

beforeEach(() => {
  toastError.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("playMedia", () => {
  it("tells the user when the connection is lost", async () => {
    vi.spyOn(api, "playMedia").mockRejectedValue(new ConnectionLostError());

    await playMedia("library://album/1");

    expect(toastError.mock.calls).toEqual([["play_failed"]]);
  });

  it("adds no second toast to the server's own reason", async () => {
    const reason = "Spotify is already playing on Kitchen.";
    vi.spyOn(api, "playMedia").mockRejectedValue(
      new ApiCommandError(reason, 29, reason),
    );

    await playMedia("library://album/1");

    expect(toastError).not.toHaveBeenCalled();
  });

  it("passes the request on and shows nothing when it succeeds", async () => {
    const request = vi.spyOn(api, "playMedia").mockResolvedValue(undefined);

    await playMedia("library://album/1", QueueOption.REPLACE, {
      shuffle: true,
    });

    expect(request.mock.calls).toEqual([
      ["library://album/1", QueueOption.REPLACE, { shuffle: true }],
    ]);
    expect(toastError).not.toHaveBeenCalled();
  });
});

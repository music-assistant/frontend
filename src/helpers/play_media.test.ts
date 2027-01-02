import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }));

vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));
vi.mock("vue-sonner", () => ({ toast: { error: toastError } }));

import { useStartingItems } from "@/composables/useStartingItems";
import { playMedia, playMediaFrom } from "@/helpers/play_media";
import { api, ApiCommandError, ConnectionLostError } from "@/plugins/api";
import { QueueOption } from "@/plugins/api/interfaces";
import { track } from "../../tests/fixtures/track";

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

describe("an item that is starting", () => {
  const { isStarting } = useStartingItems();
  const song = track({ item_id: "7", uri: "library://track/7" });
  const otherSong = track({ item_id: "8", uri: "library://track/8" });

  /** A play request the server answers when told to. */
  const pendingRequest = () => {
    const { promise, resolve, reject } = Promise.withResolvers<void>();
    const request = vi.spyOn(api, "playMedia").mockReturnValue(promise);
    return { request, resolve, reject };
  };

  it.each([undefined, QueueOption.PLAY, QueueOption.REPLACE])(
    "is known until it plays (option: %s)",
    async (option) => {
      const { resolve } = pendingRequest();
      const played = playMedia([song, otherSong], option);

      expect(isStarting("library://track/7")).toBe(true);
      expect(isStarting("library://track/8")).toBe(true);

      resolve();
      await played;
      expect(isStarting("library://track/7")).toBe(false);
      expect(isStarting("library://track/8")).toBe(false);
    },
  );

  it("is free again when it fails to play", async () => {
    const { reject } = pendingRequest();
    const played = playMedia(song);

    reject(new ConnectionLostError());
    await played;

    expect(isStarting("library://track/7")).toBe(false);
  });

  it.each([QueueOption.NEXT, QueueOption.REPLACE_NEXT, QueueOption.ADD])(
    "is not one that only joins the queue (option: %s)",
    async (option) => {
      const { resolve } = pendingRequest();
      const queued = playMedia(song, option);

      expect(isStarting("library://track/7")).toBe(false);

      resolve();
      await queued;
    },
  );

  it("is the item a playlist is played from, not the playlist", async () => {
    const { request, resolve } = pendingRequest();
    const played = playMediaFrom("library://playlist/1", song, {
      sort_by: "name",
    });

    expect(request.mock.calls).toEqual([
      ["library://playlist/1", undefined, { start_item: "7", sort_by: "name" }],
    ]);
    expect(isStarting("library://track/7")).toBe(true);
    expect(isStarting("library://playlist/1")).toBe(false);

    resolve();
    await played;
    expect(isStarting("library://track/7")).toBe(false);
  });
});

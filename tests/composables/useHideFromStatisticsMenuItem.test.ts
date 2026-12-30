import {
  ImageType,
  MediaType,
  Scope,
  type MediaItemImage,
} from "@/plugins/api/interfaces";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { itemMapping } from "../fixtures/itemMapping";

const { hideTrack, showTrack, toastSuccess, toastError, emitEvent, hasScope } =
  vi.hoisted(() => ({
    hideTrack: vi.fn(),
    showTrack: vi.fn(),
    toastSuccess: vi.fn(),
    toastError: vi.fn(),
    emitEvent: vi.fn(),
    hasScope: vi.fn((_scope: Scope) => true as boolean),
  }));

vi.mock("@/plugins/api", () => ({
  default: { hideTrack, showTrack },
}));
vi.mock("@/plugins/auth", () => ({
  authManager: { hasScope },
}));
vi.mock("@/plugins/eventbus", () => ({
  eventbus: { emit: emitEvent },
}));
vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));
vi.mock("vue-sonner", () => ({
  toast: { success: toastSuccess, error: toastError },
}));

import { useHideFromStatisticsMenuItem } from "@/composables/useHideFromStatisticsMenuItem";

function track(overrides?: Parameters<typeof itemMapping>[0]) {
  return itemMapping({
    media_type: MediaType.TRACK,
    item_id: "track-1",
    provider: "spotify",
    name: "Test Track",
    ...overrides,
  });
}

describe("useHideFromStatisticsMenuItem", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hasScope.mockReturnValue(true);
  });

  it("returns undefined when inOwnStatistics is false", () => {
    expect(useHideFromStatisticsMenuItem(track(), false)).toBeUndefined();
  });

  it("returns undefined for non-track media types", () => {
    expect(
      useHideFromStatisticsMenuItem(
        track({ media_type: MediaType.ALBUM }),
        true,
      ),
    ).toBeUndefined();
    expect(
      useHideFromStatisticsMenuItem(
        track({ media_type: MediaType.ARTIST }),
        true,
      ),
    ).toBeUndefined();
  });

  it("returns undefined without LIBRARY_WRITE scope", () => {
    hasScope.mockImplementation(
      (scope: Scope) => scope !== Scope.LIBRARY_WRITE,
    );
    expect(useHideFromStatisticsMenuItem(track(), true)).toBeUndefined();
  });

  it("returns a menu item for a track in own statistics", () => {
    const item = useHideFromStatisticsMenuItem(track(), true);
    expect(item).toBeDefined();
    expect(item?.label).toBe("statistics_hide_track");
    expect(item?.icon).toBeDefined();
  });

  describe("action", () => {
    it("calls hideTrack and emits the event on success", async () => {
      hideTrack.mockResolvedValue(undefined);
      toastSuccess.mockImplementation(() => {});
      const item = useHideFromStatisticsMenuItem(track(), true)!;

      await item.action!();

      expect(hideTrack).toHaveBeenCalledWith(
        "track-1",
        "spotify",
        "Test Track",
        undefined,
        { suppressGlobalError: true },
      );
      expect(emitEvent).toHaveBeenCalledWith("statisticsHiddenTracksChanged");
      expect(toastSuccess).toHaveBeenCalledWith(
        "statistics_hidden_track_added",
        expect.objectContaining({ action: expect.any(Object) }),
      );
    });

    it("shows an error toast when hideTrack fails", async () => {
      hideTrack.mockRejectedValue(new Error("network error"));
      const item = useHideFromStatisticsMenuItem(track(), true)!;

      await item.action!();

      expect(toastError).toHaveBeenCalledWith("statistics_hidden_track_failed");
      expect(emitEvent).not.toHaveBeenCalled();
    });

    it("calls showTrack and re-emits on undo", async () => {
      hideTrack.mockResolvedValue(undefined);
      showTrack.mockResolvedValue(undefined);
      let capturedAction: (() => Promise<void>) | undefined;
      toastSuccess.mockImplementation(
        (_msg: string, opts: { action: { onClick: () => Promise<void> } }) => {
          capturedAction = opts.action.onClick;
        },
      );
      const item = useHideFromStatisticsMenuItem(track(), true)!;

      await item.action!();
      await capturedAction!();

      expect(showTrack).toHaveBeenCalledWith("track-1", "spotify", {
        suppressGlobalError: true,
      });
      expect(emitEvent).toHaveBeenCalledTimes(2);
      expect(toastSuccess).toHaveBeenLastCalledWith(
        "statistics_hidden_track_removed",
      );
    });

    it("shows an error toast when undo fails", async () => {
      hideTrack.mockResolvedValue(undefined);
      showTrack.mockRejectedValue(new Error("network error"));
      let capturedAction: (() => Promise<void>) | undefined;
      toastSuccess.mockImplementation(
        (_msg: string, opts: { action: { onClick: () => Promise<void> } }) => {
          capturedAction = opts.action.onClick;
        },
      );
      const item = useHideFromStatisticsMenuItem(track(), true)!;

      await item.action!();
      await capturedAction!();

      expect(toastError).toHaveBeenCalledWith(
        "statistics_hidden_track_undo_failed",
      );
    });

    it("passes the item image when the track has artwork", async () => {
      hideTrack.mockResolvedValue(undefined);
      toastSuccess.mockImplementation(() => {});
      const cover: MediaItemImage = {
        type: ImageType.THUMB,
        path: "https://example.com/cover.jpg",
        provider: "spotify",
        remotely_accessible: true,
      };
      const trackWithImage = track({ image: cover });
      const item = useHideFromStatisticsMenuItem(trackWithImage, true)!;

      await item.action!();

      expect(hideTrack).toHaveBeenCalledWith(
        "track-1",
        "spotify",
        "Test Track",
        cover,
        { suppressGlobalError: true },
      );
    });
  });
});

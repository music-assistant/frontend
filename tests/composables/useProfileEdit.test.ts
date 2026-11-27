import { useProfileEdit } from "@/composables/room-correction/useProfileEdit";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { roomCorrectionSession } from "../fixtures/roomCorrection";

const { client, toastError } = vi.hoisted(() => ({
  client: { list: vi.fn() },
  toastError: vi.fn(),
}));

vi.mock("@/composables/room-correction/serverClient", () => ({
  serverClient: client,
}));
vi.mock("vue-sonner", () => ({ toast: { error: toastError } }));

const UNSAVED = roomCorrectionSession({ state: "result" });

beforeEach(() => vi.clearAllMocks());

describe("useProfileEdit", () => {
  it("names the unsaved result that keeps the profile from opening", async () => {
    client.list.mockResolvedValue([UNSAVED]);
    const { unsaved, open } = useProfileEdit(
      () => "player-1",
      async () => "unsaved",
    );

    await open("profile-1");

    expect(unsaved.value).toEqual(UNSAVED);
  });

  it("opens the profile when the unsaved result ended before the list came back", async () => {
    client.list.mockResolvedValue([]);
    const edit = vi
      .fn<(profileId: string) => Promise<boolean | "unsaved">>()
      .mockResolvedValueOnce("unsaved")
      .mockResolvedValueOnce(true);
    const { unsaved, open } = useProfileEdit(() => "player-1", edit);

    await open("profile-1");

    expect(edit).toHaveBeenCalledTimes(2);
    expect(unsaved.value).toBeNull();
  });

  it("says why it could not look for the unsaved result", async () => {
    client.list.mockRejectedValue(new Error("Disconnected"));
    const { open } = useProfileEdit(
      () => "player-1",
      async () => "unsaved",
    );

    await open("profile-1");

    expect(toastError).toHaveBeenCalledWith("Something went wrong. Try again.");
  });

  it("forgets the unsaved result once the profile opens", async () => {
    client.list.mockResolvedValue([UNSAVED]);
    const edit = vi
      .fn<(profileId: string) => Promise<boolean | "unsaved">>()
      .mockResolvedValueOnce("unsaved")
      .mockResolvedValueOnce(true);
    const { unsaved, open } = useProfileEdit(() => "player-1", edit);
    await open("profile-1");
    await open("profile-1");

    expect(unsaved.value).toBeNull();
  });
});

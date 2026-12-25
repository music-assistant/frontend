import { useGenreThumbs } from "@/composables/useGenreThumbs";
import { describe, expect, it, vi } from "vitest";
import { genre } from "../fixtures/genre";

const { getGenre } = vi.hoisted(() => ({ getGenre: vi.fn() }));
vi.mock("@/plugins/api", () => ({ api: { getGenre } }));

describe("useGenreThumbs", () => {
  it("loads each genre once and keeps a failed one without artwork", async () => {
    getGenre.mockImplementation((id: string) =>
      id === "1"
        ? Promise.resolve(genre({ item_id: id }))
        : Promise.reject(new Error("gone")),
    );
    const { genres, load } = useGenreThumbs(() => "library");

    await load([1, 2]);
    await load([1, 2]);

    expect(getGenre).toHaveBeenCalledTimes(2);
    expect(genres.value[1]?.item_id).toBe("1");
    expect(genres.value[2]).toBeUndefined();
  });
});

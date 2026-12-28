import { api } from "@/plugins/api";
import { MediaType } from "@/plugins/api/interfaces";
import { afterEach, describe, expect, it, vi } from "vitest";

describe("AI search commands", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("asks for the AI search of the user without an error toast", async () => {
    const spy = vi.spyOn(api, "sendCommand").mockResolvedValue(null);

    await expect(api.getAISearchInfo()).resolves.toBeNull();

    expect(spy).toHaveBeenCalledWith("ai/search/info", undefined, {
      suppressGlobalError: true,
    });
  });

  it("asks for suggestions without an error toast", async () => {
    const spy = vi.spyOn(api, "sendCommand").mockResolvedValue([]);

    await api.getAISearchSuggestions("the theme song of Titanic", [
      MediaType.TRACK,
    ]);

    expect(spy).toHaveBeenCalledWith(
      "ai/search/suggestions",
      {
        search_query: "the theme song of Titanic",
        media_types: [MediaType.TRACK],
      },
      { suppressGlobalError: true },
    );
  });
});

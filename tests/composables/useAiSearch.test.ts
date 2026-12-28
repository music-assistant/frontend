import { useAiSearch } from "@/composables/useAiSearch";
import { ApiCommandError } from "@/plugins/api/errors";
import { MediaType, type AISearchSuggestion } from "@/plugins/api/interfaces";
import { flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, ref, type EffectScope } from "vue";

const mocks = vi.hoisted(() => ({
  getInfo: vi.fn(),
  getSuggestions: vi.fn(),
  isPartyGuest: vi.fn(),
}));

vi.mock("@/plugins/api", () => ({
  api: {
    getAISearchInfo: mocks.getInfo,
    getAISearchSuggestions: mocks.getSuggestions,
  },
}));

vi.mock("@/plugins/auth", () => ({
  authManager: { isPartyGuest: mocks.isPartyGuest },
}));

const TITANIC: AISearchSuggestion = {
  media_type: MediaType.TRACK,
  name: "My Heart Will Go On",
  artist: "Céline Dion",
  search_query: "My Heart Will Go On Céline Dion",
};
const SOUNDTRACK: AISearchSuggestion = {
  media_type: MediaType.ALBUM,
  name: "Titanic",
  artist: null,
  search_query: "Titanic soundtrack",
};
// a real band, but too short a text for the ordinary search
const BAND_X: AISearchSuggestion = {
  media_type: MediaType.ARTIST,
  name: "X",
  artist: null,
  search_query: "X",
};
const TYPED = "the theme song of Titanic";

let scope: EffectScope;

function setup() {
  const isOpen = ref(false);
  const query = ref("");
  const mediaTypes = ref<MediaType[]>([]);
  const filterKey = ref("");
  // the text each ordinary search was run for
  const searches: string[] = [];
  const aiSearch = scope.run(() =>
    useAiSearch({
      isOpen,
      query,
      mediaTypes,
      filterKey,
      canSearch: (text) => text.trim().length >= 2,
      search: () => searches.push(query.value),
    }),
  )!;
  return { isOpen, query, mediaTypes, filterKey, searches, ...aiSearch };
}

/** An opened search window with AI search available and a text typed in. */
async function setupTyped() {
  const context = setup();
  context.isOpen.value = true;
  await flushPromises();
  context.query.value = TYPED;
  return context;
}

/** Let the AI service answer only when the test says so. */
function holdAnswer() {
  let answer!: (suggestions: AISearchSuggestion[]) => void;
  mocks.getSuggestions.mockReturnValue(
    new Promise((resolve) => {
      answer = resolve;
    }),
  );
  return (suggestions: AISearchSuggestion[]) => {
    answer(suggestions);
    return flushPromises();
  };
}

beforeEach(() => {
  scope = effectScope();
  mocks.isPartyGuest.mockReturnValue(false);
  mocks.getInfo.mockResolvedValue({
    engine_name: "Home Assistant AI",
    media_types: [MediaType.TRACK, MediaType.ALBUM],
  });
  mocks.getSuggestions.mockResolvedValue([TITANIC, SOUNDTRACK]);
});

afterEach(() => {
  scope.stop();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

describe("useAiSearch availability", () => {
  it("asks for the AI service when the window opens", async () => {
    const { isOpen, available, engineName } = setup();
    expect(mocks.getInfo).not.toHaveBeenCalled();

    isOpen.value = true;
    await flushPromises();

    expect(available.value).toBe(true);
    expect(engineName.value).toBe("Home Assistant AI");
    expect(mocks.getSuggestions).not.toHaveBeenCalled();
  });

  it("is not available without an AI service", async () => {
    mocks.getInfo.mockResolvedValue(null);
    const { isOpen, available } = setup();

    isOpen.value = true;
    await flushPromises();

    expect(available.value).toBe(false);
  });

  it("is quietly not available when the server gives an error", async () => {
    const consoleError = vi.spyOn(console, "error");
    mocks.getInfo.mockRejectedValue(new Error("Invalid command"));
    const { isOpen, available } = setup();

    isOpen.value = true;
    await flushPromises();

    expect(available.value).toBe(false);
    expect(consoleError).not.toHaveBeenCalled();
  });

  it("is only available for media types the AI service can suggest", async () => {
    const { isOpen, mediaTypes, available } = setup();
    isOpen.value = true;
    await flushPromises();

    mediaTypes.value = [MediaType.ALBUM];
    expect(available.value).toBe(true);
    mediaTypes.value = [MediaType.PLAYLIST];
    expect(available.value).toBe(false);
    mediaTypes.value = [];
    expect(available.value).toBe(true);
  });

  it("asks nothing for a party guest", async () => {
    mocks.isPartyGuest.mockReturnValue(true);
    const { isOpen, available } = setup();

    isOpen.value = true;
    await flushPromises();

    expect(mocks.getInfo).not.toHaveBeenCalled();
    expect(available.value).toBe(false);
  });

  it("checks again on each open", async () => {
    const { isOpen, available } = setup();
    isOpen.value = true;
    await flushPromises();
    expect(available.value).toBe(true);

    isOpen.value = false;
    await flushPromises();
    mocks.getInfo.mockResolvedValue(null);
    isOpen.value = true;
    await flushPromises();

    expect(available.value).toBe(false);
  });
});

describe("useAiSearch search", () => {
  it("searches for the first suggestion and keeps the others", async () => {
    const { query, line, searches, searchWithAi } = await setupTyped();

    await searchWithAi();

    expect(mocks.getSuggestions).toHaveBeenCalledExactlyOnceWith(
      TYPED,
      undefined,
    );
    expect(query.value).toBe(TITANIC.search_query);
    expect(searches).toEqual([TITANIC.search_query]);
    expect(line.value).toEqual({
      kind: "searched",
      typedText: TYPED,
      suggestions: [TITANIC, SOUNDTRACK],
      current: TITANIC,
    });
  });

  it("sends the selected media types", async () => {
    const { mediaTypes, searchWithAi } = await setupTyped();
    mediaTypes.value = [MediaType.ALBUM];

    await searchWithAi();

    expect(mocks.getSuggestions).toHaveBeenCalledWith(TYPED, [MediaType.ALBUM]);
  });

  it("searches for another suggestion and keeps the line", async () => {
    const { query, line, searches, searchWithAi, searchSuggestion } =
      await setupTyped();
    await searchWithAi();

    searchSuggestion(SOUNDTRACK);

    expect(query.value).toBe(SOUNDTRACK.search_query);
    expect(searches).toEqual([TITANIC.search_query, SOUNDTRACK.search_query]);
    expect(line.value).toMatchObject({
      kind: "searched",
      typedText: TYPED,
      current: SOUNDTRACK,
    });
  });

  it("goes back to the typed text", async () => {
    const { query, line, searches, searchWithAi, searchTypedText } =
      await setupTyped();
    await searchWithAi();

    searchTypedText();

    expect(query.value).toBe(TYPED);
    expect(searches).toEqual([TITANIC.search_query, TYPED]);
    expect(line.value).toBeUndefined();
  });

  it("asks about the typed text again with the AI's suggestion in the box", async () => {
    const { query, line, searchWithAi, dismissLine } = await setupTyped();
    await searchWithAi();
    expect(query.value).toBe(TITANIC.search_query);

    await searchWithAi();

    expect(mocks.getSuggestions).toHaveBeenCalledTimes(2);
    expect(mocks.getSuggestions).toHaveBeenLastCalledWith(TYPED, undefined);
    expect(line.value).toMatchObject({ kind: "searched", typedText: TYPED });

    // also when the line with the way back is gone
    dismissLine();
    await searchWithAi();

    expect(mocks.getSuggestions).toHaveBeenCalledTimes(3);
    expect(mocks.getSuggestions).toHaveBeenLastCalledWith(TYPED, undefined);
    expect(line.value).toMatchObject({ kind: "searched", typedText: TYPED });
  });

  it("keeps the typed text when there is no suggestion", async () => {
    mocks.getSuggestions.mockResolvedValue([]);
    const { query, line, searches, searchWithAi } = await setupTyped();

    await searchWithAi();

    expect(line.value).toEqual({ kind: "no_suggestion" });
    expect(query.value).toBe(TYPED);
    expect(searches).toEqual([]);
  });

  it("says so when the AI service did not answer", async () => {
    mocks.getSuggestions.mockRejectedValue(new Error("timeout"));
    const { query, line, requesting, searches, searchWithAi } =
      await setupTyped();

    await searchWithAi();

    expect(line.value).toEqual({ kind: "failed" });
    expect(query.value).toBe(TYPED);
    expect(searches).toEqual([]);
    expect(requesting.value).toBe(false);
  });

  it("gives the server's own reason for a failure", async () => {
    const reason = "The AI engine is busy. Please try again in a minute.";
    mocks.getSuggestions.mockRejectedValue(
      new ApiCommandError(reason, 21, reason),
    );
    const { line, searchWithAi } = await setupTyped();

    await searchWithAi();

    expect(line.value).toEqual({ kind: "failed", reason });
  });

  it("leaves out a suggestion that is too short to search for", async () => {
    mocks.getSuggestions.mockResolvedValue([BAND_X, SOUNDTRACK]);
    const { line, searches, searchWithAi } = await setupTyped();

    await searchWithAi();

    expect(searches).toEqual([SOUNDTRACK.search_query]);
    expect(line.value).toEqual({
      kind: "searched",
      typedText: TYPED,
      suggestions: [SOUNDTRACK],
      current: SOUNDTRACK,
    });
  });

  it("has no suggestion when all are too short to search for", async () => {
    mocks.getSuggestions.mockResolvedValue([BAND_X]);
    const { query, line, searches, searchWithAi } = await setupTyped();

    await searchWithAi();

    expect(line.value).toEqual({ kind: "no_suggestion" });
    expect(query.value).toBe(TYPED);
    expect(searches).toEqual([]);
  });

  it("knows only the text the AI put in the box as its own", async () => {
    const { query, searchWithAi } = await setupTyped();
    await searchWithAi();

    // an alternative that was never used, typed by the user
    query.value = SOUNDTRACK.search_query;
    await searchWithAi();
    expect(mocks.getSuggestions).toHaveBeenLastCalledWith(
      SOUNDTRACK.search_query,
      undefined,
    );
  });

  it("runs one request at a time and none for an empty text", async () => {
    const answer = holdAnswer();
    const { query, requesting, searchWithAi } = await setupTyped();

    query.value = "  ";
    void searchWithAi();
    expect(mocks.getSuggestions).not.toHaveBeenCalled();

    query.value = TYPED;
    void searchWithAi();
    void searchWithAi();
    expect(requesting.value).toBe(true);
    expect(mocks.getSuggestions).toHaveBeenCalledOnce();

    await answer([]);
    expect(requesting.value).toBe(false);
  });

  it.each<[string, (context: Awaited<ReturnType<typeof setupTyped>>) => void]>([
    ["the text changed", ({ query }) => (query.value = "something else")],
    ["the filters changed", ({ filterKey }) => (filterKey.value = "album")],
    ["the window closed", ({ isOpen }) => (isOpen.value = false)],
    [
      "the text changed and changed back",
      ({ query }) => {
        query.value = "something else";
        query.value = TYPED;
      },
    ],
    ["another search ran", ({ dismissLine }) => dismissLine()],
  ])("drops an answer that arrives after %s", async (_, change) => {
    const answer = holdAnswer();
    const context = await setupTyped();
    void context.searchWithAi();

    change(context);
    expect(context.requesting.value).toBe(false);
    const textAfterChange = context.query.value;
    await answer([TITANIC]);

    expect(context.searches).toEqual([]);
    expect(context.query.value).toBe(textAfterChange);
    expect(context.line.value).toBeUndefined();
  });

  it("asks about another text without waiting for the first answer", async () => {
    const answerFirst = holdAnswer();
    const { query, requesting, line, searches, searchWithAi } =
      await setupTyped();
    void searchWithAi();

    const answerSecond = holdAnswer();
    query.value = "something else";
    void searchWithAi();
    expect(mocks.getSuggestions).toHaveBeenCalledTimes(2);

    await answerFirst([TITANIC]);
    expect(requesting.value).toBe(true);
    expect(line.value).toBeUndefined();

    await answerSecond([SOUNDTRACK]);
    expect(requesting.value).toBe(false);
    expect(searches).toEqual([SOUNDTRACK.search_query]);
  });

  it("drops an answer that arrives after the window is gone", async () => {
    const answer = holdAnswer();
    const { searches, searchWithAi } = await setupTyped();
    void searchWithAi();

    scope.stop();
    await answer([TITANIC]);

    expect(searches).toEqual([]);
  });

  it.each<[string, (context: Awaited<ReturnType<typeof setupTyped>>) => void]>([
    ["the text changes", ({ query }) => (query.value = "something else")],
    ["the filters change", ({ filterKey }) => (filterKey.value = "album")],
    ["the window closes", ({ isOpen }) => (isOpen.value = false)],
    ["another search runs", ({ dismissLine }) => dismissLine()],
  ])("removes the line when %s", async (_, change) => {
    const context = await setupTyped();
    await context.searchWithAi();
    expect(context.line.value).toBeDefined();

    change(context);

    expect(context.line.value).toBeUndefined();
  });
});

import { ref } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useWordLyricsClock } from "@/composables/lyrics/useWordLyricsClock";
import { registerPlayerClock } from "@/helpers/playerClock";
import { PlayerFeature, type MediaItemLyrics } from "@/plugins/api/interfaces";

const { storeMock } = vi.hoisted(() => ({
  storeMock: {
    activePlayer: undefined as
      { player_id: string; supported_features?: PlayerFeature[] } | undefined,
  },
}));

vi.mock("@/plugins/store", () => ({ store: storeMock }));

const withWords = (): MediaItemLyrics[] => [
  {
    lines: [
      {
        text: "hello",
        start: 1,
        words: [{ text: "hello", start: 1, end: 2 }],
      },
    ],
  },
];

const lineOnly = (): MediaItemLyrics[] => [
  { lines: [{ text: "line", start: 1 }] },
];

let unregister: (() => void) | undefined;

beforeEach(() => {
  storeMock.activePlayer = {
    player_id: "p1",
    supported_features: [PlayerFeature.ACCURATE_TIME],
  };
});

afterEach(() => {
  unregister?.();
  unregister = undefined;
  storeMock.activePlayer = undefined;
});

describe("useWordLyricsClock", () => {
  it("requires the feature, a registered clock and word timings", () => {
    const words = ref<MediaItemLyrics[] | null>(withWords());
    const { accurateTime, usePlayerClock } = useWordLyricsClock(words);

    expect(accurateTime.value).toBe(false);
    expect(usePlayerClock.value).toBe(false);

    unregister = registerPlayerClock("p1", () => 12);
    expect(accurateTime.value).toBe(true);
    expect(usePlayerClock.value).toBe(true);

    unregister();
    unregister = undefined;
    expect(accurateTime.value).toBe(false);
  });

  it("rejects line-only documents and players without the feature", () => {
    const words = ref<MediaItemLyrics[] | null>(withWords());
    const { accurateTime } = useWordLyricsClock(words);
    unregister = registerPlayerClock("p1", () => 12);
    expect(accurateTime.value).toBe(true);

    words.value = lineOnly();
    expect(accurateTime.value).toBe(false);

    words.value = withWords();
    storeMock.activePlayer = { player_id: "p1", supported_features: [] };
    expect(accurateTime.value).toBe(false);

    storeMock.activePlayer = undefined;
    expect(accurateTime.value).toBe(false);
  });
});

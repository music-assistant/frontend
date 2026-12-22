import { clickPlaysItem } from "@/composables/clickActions";
import type { MediaItemTypeOrItemMapping } from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import { store } from "@/plugins/store";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { computed } from "vue";
import { album } from "../fixtures/album";
import { artist } from "../fixtures/artist";
import { audioSource } from "../fixtures/audioSource";
import { audiobook } from "../fixtures/audiobook";
import { genre } from "../fixtures/genre";
import { playlist } from "../fixtures/playlist";
import { podcastEpisode } from "../fixtures/podcastEpisode";
import { radio } from "../fixtures/radio";
import { BUILTIN_ROLE_SCOPES, scopeChecker } from "../fixtures/scopes";
import { track } from "../fixtures/track";
import { user } from "../fixtures/user";

const { getCoreConfigValue } = vi.hoisted(() => ({
  getCoreConfigValue: vi.fn(),
}));

vi.mock("@/plugins/api", () => {
  const api = { getCoreConfigValue };
  return { api, default: api };
});
vi.mock("@/plugins/store", async () => {
  const { reactive } = await import("vue");
  return { store: reactive({ currentUser: undefined }) };
});
// signed in as a member unless a test says otherwise
vi.mock("@/plugins/auth", () => ({ authManager: { hasScope: vi.fn() } }));

const items: [string, MediaItemTypeOrItemMapping, boolean][] = [
  ["click_action_artist", artist(), false],
  ["click_action_album", album(), false],
  ["click_action_playlist", playlist(), false],
  ["click_action_genre", genre({ is_playable: true }), false],
  ["click_action_track", track(), true],
  ["click_action_radio", radio(), true],
  ["click_action_podcast_episode", podcastEpisode(), true],
];

const choose = (preferences: Record<string, unknown>) => {
  store.currentUser = user({ preferences });
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(authManager.hasScope).mockImplementation(
    scopeChecker(BUILTIN_ROLE_SCOPES.user),
  );
  choose({});
});

describe("clickPlaysItem", () => {
  it.each(items)(
    "follows the built-in default until the user chooses (%s)",
    (_key, item, plays) => {
      expect(clickPlaysItem(item)).toBe(plays);
      expect(getCoreConfigValue).not.toHaveBeenCalled();
    },
  );

  it.each(items)("plays the item when %s is 'play'", (key, item) => {
    choose({ [key]: "play" });

    expect(clickPlaysItem(item)).toBe(true);
  });

  it.each(items)("opens the item when %s is 'browse'", (key, item) => {
    choose({ [key]: "browse" });

    expect(clickPlaysItem(item)).toBe(false);
  });

  it.each(items)(
    "follows the built-in default when %s holds an unknown value",
    (key, item, plays) => {
      choose({ [key]: "something_else" });

      expect(clickPlaysItem(item)).toBe(plays);
    },
  );

  it("follows the built-in default before the user is known", () => {
    store.currentUser = undefined;

    expect(clickPlaysItem(track())).toBe(true);
    expect(clickPlaysItem(album())).toBe(false);
  });

  it("opens an item that can not be played, whatever the user chose", () => {
    choose({ click_action_genre: "play" });

    expect(clickPlaysItem(genre({ is_playable: false }))).toBe(false);
  });

  it("opens an item of a media type without a choice", () => {
    expect(clickPlaysItem(audiobook())).toBe(false);
  });

  it("always plays an audio source, which has no details view", () => {
    choose({ click_action_track: "browse", click_action_radio: "browse" });

    expect(clickPlaysItem(audioSource())).toBe(true);
  });

  it.each(items)(
    "keeps a guest opening the item, whatever %s holds",
    (key, item) => {
      vi.mocked(authManager.hasScope).mockImplementation(
        scopeChecker(BUILTIN_ROLE_SCOPES.guest),
      );
      choose({ [key]: "play" });

      expect(clickPlaysItem(item)).toBe(false);
    },
  );

  it("follows a changed choice right away", () => {
    const plays = computed(() => clickPlaysItem(album()));
    expect(plays.value).toBe(false);

    store.currentUser!.preferences = { click_action_album: "play" };

    expect(plays.value).toBe(true);
  });
});

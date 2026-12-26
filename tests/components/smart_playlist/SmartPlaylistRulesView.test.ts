import SmartPlaylistRulesView from "@/components/smart_playlist/SmartPlaylistRulesView.vue";
import type { SmartPlaylistRules } from "@/plugins/api/interfaces";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/plugins/api", () => ({ default: { providers: {} } }));

enableAutoUnmount(afterEach);

const baseRules: SmartPlaylistRules = {
  genre_ids: [],
  artist_ids: [],
  album_ids: [],
  favorites_only: false,
  logic: "OR",
  limit: 100,
};

const mountView = (rules: Partial<SmartPlaylistRules>) =>
  mount(SmartPlaylistRulesView, {
    props: { rules: { ...baseRules, ...rules } },
  });

describe("SmartPlaylistRulesView playlist rules", () => {
  it("shows included and excluded playlists by their stored names", () => {
    const text = mountView({
      included_playlist_uris: ["library://playlist/3"],
      excluded_playlist_uris: ["library://playlist/8"],
      included_playlist_names: { "library://playlist/3": "Road trip" },
      excluded_playlist_names: { "library://playlist/8": "Christmas" },
    }).text();

    expect(text).toContain("In playlist");
    expect(text).toContain("Road trip");
    expect(text).toContain("Not in playlist");
    expect(text).toContain("Christmas");
  });

  it("shows the playlist id, not the URI, when no name is stored", () => {
    const text = mountView({
      included_playlist_uris: ["library://playlist/3"],
    }).text();

    expect(text).toContain("3");
    expect(text).not.toContain("library://");
  });

  it("states the match logic when a playlist is the only include rule", () => {
    const text = mountView({
      included_playlist_uris: ["library://playlist/3"],
    }).text();

    expect(text).toMatch(/Match\s*any\s*of the following rules/);
  });
});

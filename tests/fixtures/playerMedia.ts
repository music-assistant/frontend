import { MediaType, type PlayerMedia } from "@/plugins/api/interfaces";

/**
 * The complete media a player has loaded, for tests that only care about a few
 * of its fields but should still model a payload the server can send.
 */
export function playerMedia(overrides: Partial<PlayerMedia> = {}): PlayerMedia {
  return {
    uri: "test://media",
    media_type: MediaType.TRACK,
    title: null,
    artist: null,
    album: null,
    image_url: null,
    palette: null,
    duration: null,
    source_id: null,
    elapsed_time: null,
    elapsed_time_last_updated: null,
    queue_item_id: null,
    ...overrides,
  };
}

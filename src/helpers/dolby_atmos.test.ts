import { hasDolbyAtmos } from "@/helpers/dolby_atmos";
import { SpatialFormat } from "@/plugins/api/interfaces";
import { describe, expect, it } from "vitest";
import { album } from "../../tests/fixtures/album";
import { artist } from "../../tests/fixtures/artist";
import { audioFormat } from "../../tests/fixtures/audioFormat";
import { itemMapping } from "../../tests/fixtures/itemMapping";
import { providerMapping } from "../../tests/fixtures/providerMapping";
import { track } from "../../tests/fixtures/track";

const stereo = providerMapping();
const atmos = providerMapping({
  audio_format: audioFormat({ spatial_format: SpatialFormat.DOLBY_ATMOS }),
});

describe("hasDolbyAtmos", () => {
  it.each([
    ["track", track],
    ["album", album],
  ])("finds it on any provider mapping of a %s", (_type, make) => {
    expect(hasDolbyAtmos(make({ provider_mappings: [atmos] }))).toBe(true);
    expect(hasDolbyAtmos(make({ provider_mappings: [stereo, atmos] }))).toBe(
      true,
    );
  });

  it.each([undefined, null])(
    "is false for a stereo item (spatial_format: %s)",
    (spatial_format) => {
      const mapping = providerMapping({
        audio_format: audioFormat({ spatial_format }),
      });
      expect(hasDolbyAtmos(track({ provider_mappings: [mapping] }))).toBe(
        false,
      );
    },
  );

  it("is false for an item without audio of its own", () => {
    expect(hasDolbyAtmos(artist())).toBe(false);
    expect(hasDolbyAtmos(itemMapping())).toBe(false);
  });
});

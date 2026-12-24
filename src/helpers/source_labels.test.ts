import {
  ArtistType,
  ProviderFeature,
  ProviderOffering,
  ProviderType,
} from "@/plugins/api/interfaces";
import { describe, expect, it } from "vitest";
import { providerInstance } from "../../tests/fixtures/providerInstance";
import { providerManifest } from "../../tests/fixtures/providerManifest";
import { getSourceLabels } from "./source_labels";

describe("what a source offers", () => {
  it.each([
    [ProviderOffering.ARTIST, "library"],
    [ProviderOffering.ALBUM, "library"],
    [ProviderOffering.TRACK, "library"],
    [ProviderOffering.PLAYLIST, "library"],
    [ProviderOffering.RADIO, "radio"],
    [ProviderOffering.PODCAST, "podcasts"],
    [ProviderOffering.AUDIOBOOK, "audiobooks"],
  ])("labels a source whose manifest names %s with %s", (mediaType, label) => {
    expect(
      getSourceLabels(providerManifest({ provides: [mediaType] })),
    ).toEqual([label]);
  });

  it("gives each label once, in the order the labels show", () => {
    expect(
      getSourceLabels(
        providerManifest({
          provides: [
            ProviderOffering.AUDIOBOOK,
            ProviderOffering.TRACK,
            ProviderOffering.PODCAST,
            ProviderOffering.ALBUM,
          ],
        }),
      ),
    ).toEqual(["library", "podcasts", "audiobooks"]);
  });

  it("gives no labels when nothing says what a source offers", () => {
    expect(getSourceLabels(providerManifest())).toEqual([]);
    expect(getSourceLabels(undefined)).toEqual([]);
  });

  it("labels a plugin declaring audio sources in its manifest as a live source only", () => {
    const manifest = providerManifest({
      type: ProviderType.PLUGIN,
      provides: [ProviderOffering.AUDIO_SOURCE],
    });

    expect(getSourceLabels(manifest)).toEqual(["live"]);
  });

  it("gives the Sendspin player provider, which declares audio sources for its line-ins, no live label", () => {
    const manifest = providerManifest({
      domain: "sendspin",
      type: ProviderType.PLAYER,
      provides: [ProviderOffering.AUDIO_SOURCE],
    });

    expect(getSourceLabels(manifest)).toEqual([]);
  });

  describe("of a source that is set up", () => {
    // every media type a source for your own files can be set up for
    const files = providerManifest({
      provides: [
        ProviderOffering.ARTIST,
        ProviderOffering.ALBUM,
        ProviderOffering.TRACK,
        ProviderOffering.PLAYLIST,
        ProviderOffering.AUDIOBOOK,
        ProviderOffering.PODCAST,
      ],
    });

    it("labels a source for your own files with what it is set up for only", () => {
      const music = providerInstance({
        is_streaming_provider: false,
        supported_features: [
          ProviderFeature.LIBRARY_ARTISTS,
          ProviderFeature.LIBRARY_ALBUMS,
          ProviderFeature.LIBRARY_TRACKS,
          ProviderFeature.LIBRARY_PLAYLISTS,
        ],
        supported_artist_types: [ArtistType.SINGER],
      });
      const audiobooks = providerInstance({
        is_streaming_provider: false,
        // the authors and narrators sync as artists
        supported_features: [
          ProviderFeature.LIBRARY_AUDIOBOOKS,
          ProviderFeature.LIBRARY_ARTISTS,
        ],
        supported_artist_types: [ArtistType.AUTHOR, ArtistType.NARRATOR],
      });

      expect(getSourceLabels(files, music)).toEqual(["library"]);
      expect(getSourceLabels(files, audiobooks)).toEqual(["audiobooks"]);
    });

    it("keeps the labels of a streaming source, whatever it syncs", () => {
      const manifest = providerManifest({
        provides: [ProviderOffering.TRACK, ProviderOffering.RADIO],
      });
      const provider = providerInstance({
        is_streaming_provider: true,
        supported_features: [ProviderFeature.LIBRARY_TRACKS],
      });

      expect(getSourceLabels(manifest, provider)).toEqual(["library", "radio"]);
    });

    it("gives no label for what the manifest does not name", () => {
      const manifest = providerManifest({
        provides: [ProviderOffering.AUDIOBOOK],
      });
      const provider = providerInstance({
        is_streaming_provider: false,
        supported_features: [
          ProviderFeature.LIBRARY_AUDIOBOOKS,
          ProviderFeature.LIBRARY_PLAYLISTS,
        ],
      });

      expect(getSourceLabels(manifest, provider)).toEqual(["audiobooks"]);
    });

    it("keeps the live label of a plugin playing audio into Music Assistant", () => {
      const manifest = providerManifest({
        type: ProviderType.PLUGIN,
        provides: [ProviderOffering.AUDIO_SOURCE],
      });
      const provider = providerInstance({ type: ProviderType.PLUGIN });

      expect(getSourceLabels(manifest, provider)).toEqual(["live"]);
    });
  });
});

import {
  ArtistType,
  ProviderFeature,
  ProviderOffering,
  ProviderType,
} from "@/plugins/api/interfaces";
import { describe, expect, it } from "vitest";
import { providerInstance } from "../../tests/fixtures/providerInstance";
import { providerManifest } from "../../tests/fixtures/providerManifest";
import { sourceOffers } from "./source_offerings";

// every media type a source for your own files can be set up for
const FILES_PROVIDES = [
  ProviderOffering.ARTIST,
  ProviderOffering.ALBUM,
  ProviderOffering.TRACK,
  ProviderOffering.PLAYLIST,
  ProviderOffering.AUDIOBOOK,
  ProviderOffering.PODCAST,
];

describe("what a source that is set up offers", () => {
  it.each([
    [ProviderOffering.ARTIST, ProviderFeature.LIBRARY_ARTISTS],
    [ProviderOffering.ALBUM, ProviderFeature.LIBRARY_ALBUMS],
    [ProviderOffering.TRACK, ProviderFeature.LIBRARY_TRACKS],
    [ProviderOffering.PLAYLIST, ProviderFeature.LIBRARY_PLAYLISTS],
    [ProviderOffering.RADIO, ProviderFeature.LIBRARY_RADIOS],
    [ProviderOffering.PODCAST, ProviderFeature.LIBRARY_PODCASTS],
    [ProviderOffering.AUDIOBOOK, ProviderFeature.LIBRARY_AUDIOBOOKS],
  ])("offers %s when it syncs a library of it", (offering, feature) => {
    const provider = providerInstance({
      supported_features: [feature],
      supported_artist_types: [ArtistType.SINGER],
    });

    expect(sourceOffers(offering, provider, providerManifest())).toBe(true);
    expect(sourceOffers(offering, provider)).toBe(true);
  });

  it("offers what the manifest of a streaming source names without syncing it", () => {
    const provider = providerInstance({
      is_streaming_provider: true,
      supported_features: [ProviderFeature.LIBRARY_TRACKS],
    });
    const manifest = providerManifest({
      provides: [ProviderOffering.TRACK, ProviderOffering.RADIO],
    });

    expect(sourceOffers(ProviderOffering.RADIO, provider, manifest)).toBe(true);
    expect(sourceOffers(ProviderOffering.PODCAST, provider, manifest)).toBe(
      false,
    );
  });

  it("offers only what a source for your own files is set up for", () => {
    const provider = providerInstance({
      is_streaming_provider: false,
      supported_features: [ProviderFeature.LIBRARY_AUDIOBOOKS],
    });
    const manifest = providerManifest({ provides: FILES_PROVIDES });

    expect(sourceOffers(ProviderOffering.AUDIOBOOK, provider, manifest)).toBe(
      true,
    );
    expect(sourceOffers(ProviderOffering.PODCAST, provider, manifest)).toBe(
      false,
    );
    expect(sourceOffers(ProviderOffering.TRACK, provider, manifest)).toBe(
      false,
    );
  });

  it("offers no artists from a source of authors and narrators", () => {
    const provider = providerInstance({
      is_streaming_provider: true,
      supported_features: [ProviderFeature.LIBRARY_ARTISTS],
      supported_artist_types: [ArtistType.AUTHOR, ArtistType.NARRATOR],
    });
    const manifest = providerManifest({ provides: [ProviderOffering.ARTIST] });

    expect(sourceOffers(ProviderOffering.ARTIST, provider, manifest)).toBe(
      false,
    );
  });

  it("goes by the manifest of a provider that is not a music provider", () => {
    const provider = providerInstance({ type: ProviderType.PLUGIN });
    const manifest = providerManifest({
      type: ProviderType.PLUGIN,
      provides: [ProviderOffering.AUDIO_SOURCE],
    });

    expect(
      sourceOffers(ProviderOffering.AUDIO_SOURCE, provider, manifest),
    ).toBe(true);
  });

  it("offers nothing a manifest that is missing would have to name", () => {
    const provider = providerInstance({ is_streaming_provider: true });

    expect(sourceOffers(ProviderOffering.TRACK, provider)).toBe(false);
  });
});

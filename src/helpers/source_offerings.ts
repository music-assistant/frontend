import {
  ArtistType,
  ProviderFeature,
  type ProviderInstance,
  type ProviderManifest,
  ProviderOffering,
} from "@/plugins/api/interfaces";

// the feature with which a source syncs each media type into the library
const LIBRARY_FEATURES: Readonly<
  Partial<Record<ProviderOffering, ProviderFeature>>
> = {
  [ProviderOffering.ARTIST]: ProviderFeature.LIBRARY_ARTISTS,
  [ProviderOffering.ALBUM]: ProviderFeature.LIBRARY_ALBUMS,
  [ProviderOffering.TRACK]: ProviderFeature.LIBRARY_TRACKS,
  [ProviderOffering.PLAYLIST]: ProviderFeature.LIBRARY_PLAYLISTS,
  [ProviderOffering.RADIO]: ProviderFeature.LIBRARY_RADIOS,
  [ProviderOffering.PODCAST]: ProviderFeature.LIBRARY_PODCASTS,
  [ProviderOffering.AUDIOBOOK]: ProviderFeature.LIBRARY_AUDIOBOOKS,
};

/**
 * Whether a source that is set up offers a media type: it syncs a library of
 * it, or it is a streaming source whose manifest names it.
 *
 * @param offering - The media type, as a manifest names it.
 * @param provider - The provider instance of the source.
 * @param manifest - The manifest of its provider.
 */
export function sourceOffers(
  offering: ProviderOffering,
  provider: ProviderInstance,
  manifest?: ProviderManifest,
): boolean {
  // audiobook providers offer artists as authors/narrators only
  if (
    offering === ProviderOffering.ARTIST &&
    !provider.supported_artist_types.includes(ArtistType.SINGER)
  ) {
    return false;
  }
  const libraryFeature = LIBRARY_FEATURES[offering];
  if (libraryFeature && provider.supported_features.includes(libraryFeature)) {
    return true;
  }
  // a source that does not stream holds nothing but its library: its manifest
  // names all it can be set up for, not what this one was set up for
  return (
    provider.is_streaming_provider !== false &&
    (manifest?.provides?.includes(offering) ?? false)
  );
}

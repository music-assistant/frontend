import type { SourceLabel } from "@/helpers/source_labels";
import {
  ArtistType,
  type BackgroundTask,
  MediaType,
  ProviderFeature,
  type ProviderInstance,
  type ProviderManifest,
  ProviderOffering,
  ProviderType,
} from "@/plugins/api/interfaces";
import type { RouteLocationRaw } from "vue-router";

/** The media types with a library page of their own. */
export type LibraryMediaType =
  | MediaType.ARTIST
  | MediaType.ALBUM
  | MediaType.TRACK
  | MediaType.PLAYLIST
  | MediaType.RADIO
  | MediaType.PODCAST
  | MediaType.AUDIOBOOK;

/** What the empty state of a library page has to know about that page. */
export interface LibraryPage {
  /** The id of the page's menu item. */
  menuId: string;
  /** What the manifest of a source names when it offers the media type. */
  offering: ProviderOffering;
  /** The feature of a source that syncs its own library into the page. */
  libraryFeature: ProviderFeature;
  /** The Marketplace label of the sources for the page; all music sources without one. */
  sourceLabel?: SourceLabel;
}

// the pages for music take no label: a source that plays your own files names
// no offerings in its manifest, so the label would leave it out
export const LIBRARY_PAGES: Readonly<Record<LibraryMediaType, LibraryPage>> = {
  [MediaType.ARTIST]: {
    menuId: "artists",
    offering: ProviderOffering.ARTIST,
    libraryFeature: ProviderFeature.LIBRARY_ARTISTS,
  },
  [MediaType.ALBUM]: {
    menuId: "albums",
    offering: ProviderOffering.ALBUM,
    libraryFeature: ProviderFeature.LIBRARY_ALBUMS,
  },
  [MediaType.TRACK]: {
    menuId: "tracks",
    offering: ProviderOffering.TRACK,
    libraryFeature: ProviderFeature.LIBRARY_TRACKS,
  },
  [MediaType.PLAYLIST]: {
    menuId: "playlists",
    offering: ProviderOffering.PLAYLIST,
    libraryFeature: ProviderFeature.LIBRARY_PLAYLISTS,
  },
  [MediaType.RADIO]: {
    menuId: "radios",
    offering: ProviderOffering.RADIO,
    libraryFeature: ProviderFeature.LIBRARY_RADIOS,
    sourceLabel: "radio",
  },
  [MediaType.PODCAST]: {
    menuId: "podcasts",
    offering: ProviderOffering.PODCAST,
    libraryFeature: ProviderFeature.LIBRARY_PODCASTS,
    sourceLabel: "podcasts",
  },
  [MediaType.AUDIOBOOK]: {
    menuId: "audiobooks",
    offering: ProviderOffering.AUDIOBOOK,
    libraryFeature: ProviderFeature.LIBRARY_AUDIOBOOKS,
    sourceLabel: "audiobooks",
  },
};

const BROWSE_ROUTE = "browse";

/** Up to this many sources each get a browse link of their own. */
export const MAX_BROWSE_SOURCES = 3;

/**
 * What an empty library page has to tell: `syncing` while a sync is filling it,
 * `sources` when there are sources to add items from, `no_sources` otherwise.
 */
export type LibraryEmptyKind = "syncing" | "sources" | "no_sources";

export interface LibraryEmptyState {
  kind: LibraryEmptyKind;
  /** The sources being synced while syncing, else those that can fill the page. */
  sources: ProviderInstance[];
}

/** Where an empty library page sends the user to browse for items. */
export interface BrowseTarget {
  /** The source to browse; every source, from the browse root, when left out. */
  provider?: ProviderInstance;
  route: RouteLocationRaw;
}

/**
 * What the empty library page of a media type has to tell.
 *
 * @param mediaType - The media type of the library page.
 * @param providers - The provider instances of the server.
 * @param manifests - The provider manifests, by domain.
 * @param activeSyncTasks - The library sync tasks that are waiting or running.
 */
export function getLibraryEmptyState(
  mediaType: LibraryMediaType,
  providers: readonly ProviderInstance[],
  manifests: Readonly<Record<string, ProviderManifest>>,
  activeSyncTasks: readonly BackgroundTask[],
): LibraryEmptyState {
  const sources = getLibrarySources(mediaType, providers, manifests);
  const syncing = sources.filter((provider) =>
    activeSyncTasks.some(
      (task) =>
        task.metadata.media_type === mediaType &&
        task.metadata.provider_instance === provider.instance_id,
    ),
  );
  if (syncing.length > 0) return { kind: "syncing", sources: syncing };
  return { kind: sources.length > 0 ? "sources" : "no_sources", sources };
}

/**
 * The music sources that can fill the library page of a media type: those whose
 * manifest names the media type, and those that sync a library of it. The
 * built-in source is left out, as it only holds what the user adds by hand.
 *
 * @param mediaType - The media type of the library page.
 * @param providers - The provider instances of the server.
 * @param manifests - The provider manifests, by domain.
 */
export function getLibrarySources(
  mediaType: LibraryMediaType,
  providers: readonly ProviderInstance[],
  manifests: Readonly<Record<string, ProviderManifest>>,
): ProviderInstance[] {
  const { offering, libraryFeature } = LIBRARY_PAGES[mediaType];
  return providers.filter((provider) => {
    const manifest = manifests[provider.domain];
    if (provider.type !== ProviderType.MUSIC || manifest?.builtin) return false;
    // audiobook providers offer artists as authors/narrators only
    if (
      mediaType === MediaType.ARTIST &&
      !provider.supported_artist_types.includes(ArtistType.SINGER)
    ) {
      return false;
    }
    return (
      manifest?.provides?.includes(offering) ||
      provider.supported_features.includes(libraryFeature)
    );
  });
}

/**
 * Where to browse the given sources: each available source that can be browsed
 * on its own, or the browse root once there are too many to list.
 *
 * @param sources - The sources of a library page.
 */
export function getBrowseTargets(
  sources: readonly ProviderInstance[],
): BrowseTarget[] {
  const browsable = sources.filter(
    (provider) =>
      provider.available &&
      provider.supported_features.includes(ProviderFeature.BROWSE),
  );
  if (browsable.length > MAX_BROWSE_SOURCES) {
    return [{ route: { name: BROWSE_ROUTE } }];
  }
  return browsable.map((provider) => ({
    provider,
    route: {
      name: BROWSE_ROUTE,
      query: { path: `${provider.instance_id}://` },
    },
  }));
}

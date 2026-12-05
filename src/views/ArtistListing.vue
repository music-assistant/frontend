<template>
  <section class="flex min-h-full flex-col">
    <ItemsListing
      v-if="itemDetails && config"
      :key="config.path"
      fill-height
      :icon="ArrowLeft"
      :icon-action="backToArtist"
      :title="$t(config.labelKey)"
      :subtitle="subtitle"
      :itemtype="config.itemtype"
      :path="config.path"
      :parent-item="itemDetails"
      :show-provider="true"
      :show-favorites-only-filter="config.showFavoritesOnlyFilter"
      :show-provider-filter="config.showProviderFilter"
      :single-provider-filter="true"
      :provider-filter-options="config.providerFilterOptions"
      :require-provider-selection="config.requireProviderSelection"
      :library-filter-option="config.libraryFilterOption"
      :default-provider="config.defaultProvider"
      :provider-override="config.providerOverride"
      :show-album-type-filter="config.showAlbumTypeFilter"
      :album-type-filter-options="config.albumTypeFilterOptions"
      :album-type-override="config.albumTypeOverride"
      :show-track-number="config.showTrackNumber"
      :show-refresh-button="false"
      :sort-listing="config.sortListing"
      :default-sort-by="config.defaultSortBy"
      library-toolbar
      :show-count="false"
      :load-paged-data="config.loadPagedData"
      :empty-message="config.emptyMessage"
      :restore-state="true"
      @provider-change="onProviderChange"
    />
  </section>
</template>

<script setup lang="ts">
import {
  ARTIST_RELEASE_TYPES,
  artistAlbumsBySource,
  loadArtistAppearsOn,
  loadArtistDiscography,
  loadArtistTracks,
} from "@/components/artist/artistData";
import { artistRows } from "@/components/artist/artistRows";
import { DISCOGRAPHY_TYPES_QUERY } from "@/components/artist/discographyRows";
import {
  rowSourceLabel,
  type RowSource,
} from "@/components/details/rowRegistry";
import ItemsListing, { LoadDataParams } from "@/components/ItemsListing.vue";
import { useEscapeBack } from "@/composables/useEscapeBack";
import {
  AUDIOBOOK_ARTIST_LISTING_ROUTE,
  AUDIOBOOK_ARTIST_ROUTE,
} from "@/helpers/author_narrator";
import {
  DISCOGRAPHY_TYPES,
  validDiscographyTypes,
} from "@/helpers/discography_types";
import { goBack } from "@/helpers/navigation";
import { api } from "@/plugins/api";
import {
  AlbumType,
  ListingType,
  SortDirection,
  SortField,
  type Artist,
  type MediaItemType,
} from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { ArrowLeft } from "@lucide/vue";
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

export interface Props {
  itemId: string;
  provider: string;
  // which of the artist page's shelves is shown in full
  listing: "albums" | "singles" | "tracks" | "appears_on" | "discography";
}
const props = defineProps<Props>();

interface ListingConfig {
  labelKey: string;
  itemtype: string;
  path: string;
  loadPagedData: (params: LoadDataParams) => Promise<MediaItemType[]>;
  sortListing: ListingType;
  // the sort the listing starts on, for the selected source, until the user
  // picks one
  defaultSortBy?: (provider: string[] | undefined) => string | undefined;
  showAlbumTypeFilter: boolean;
  // the album types the filter offers, when not every type
  albumTypeFilterOptions?: string[];
  // album types carried in by a link, shown on arrival instead of the saved ones
  albumTypeOverride?: string[];
  showFavoritesOnlyFilter: boolean;
  showProviderFilter: boolean;
  showTrackNumber: boolean;
  providerFilterOptions: string[];
  // what the listing says when the artist has nothing to show there
  emptyMessage?: string;
  // a required single source selection: the library or one of the providers
  // the artist is mapped to
  requireProviderSelection?: boolean;
  libraryFilterOption?: boolean;
  defaultProvider?: RowSource;
  // a source carried in by a link, shown on arrival instead of the saved one
  providerOverride?: RowSource;
}

const router = useRouter();
const route = useRoute();
const itemDetails = ref<Artist>();
// the source of the releases on screen: the one the listing is on, or the one
// they were last loaded from, so the header names it
const activeSource = ref<RowSource>();
// the source another page's "view all" link carried in, taken off the url as
// soon as it is read: it is honoured on arrival only, and a return to or
// reload of this page lands on what the user has picked since
let linkedSource: string | undefined;
// the discography types a "view all" link carried in, taken off the url the
// same way
let linkedTypes: AlbumType[] | undefined;

watch(
  () => [props.itemId, props.provider],
  async ([itemId, provider]) => {
    takeLinkedQuery();
    // the listing remounts for the new artist instead of keeping the old items
    itemDetails.value = undefined;
    activeSource.value = undefined;
    const artist = await api.getArtist(itemId, provider);
    // a slower response for a previous artist must not replace the current one
    if (itemId !== props.itemId || provider !== props.provider) return;
    itemDetails.value = artist;
  },
  { immediate: true },
);

// each shelf has its own source, so the one on screen is never another's, and
// a switch of shelf is an arrival of its own that reads the url again
watch(
  () => props.listing,
  () => {
    activeSource.value = undefined;
    takeLinkedQuery();
  },
);

// the listing can be filtered to the providers the artist is actually mapped to
const mappingProviderIds = computed(() => [
  ...new Set(
    (itemDetails.value?.provider_mappings || []).map(
      (mapping) => mapping.provider_instance,
    ),
  ),
]);

// the releases are shown one source at a time, so the header says which one
const subtitle = computed(() => {
  const name = itemDetails.value?.name || "";
  if (!activeSource.value) return name;
  return `${name} · ${rowSourceLabel(activeSource.value)}`;
});

const showsLibrary = computed(
  () => !activeSource.value || activeSource.value === "library",
);

const config = computed<ListingConfig | undefined>(() => {
  switch (props.listing) {
    case "albums":
      return {
        ...listingDefaults(),
        ...sourceSelection("albums"),
        labelKey: artistRows.definition("albums").labelKey,
        path: "artistalbums",
        showAlbumTypeFilter: true,
        sortListing: ListingType.ARTIST_ALBUMS,
        defaultSortBy: releasesDefaultSort,
        emptyMessage: showsLibrary.value
          ? $t("artist_no_library_albums")
          : undefined,
        loadPagedData: (params: LoadDataParams) =>
          loadArtistAlbumPage("albums", params),
      };
    case "singles":
      return {
        ...listingDefaults(),
        ...sourceSelection("singles_eps"),
        labelKey: artistRows.definition("singles_eps").labelKey,
        path: "artistsingles",
        sortListing: ListingType.ARTIST_ALBUMS,
        defaultSortBy: releasesDefaultSort,
        loadPagedData: (params: LoadDataParams) =>
          loadArtistAlbumPage("singles_eps", params),
      };
    case "tracks":
      return {
        ...listingDefaults(),
        labelKey: "tracks",
        itemtype: "artisttracks",
        path: "artisttracks",
        sortListing: ListingType.ARTIST_TRACKS,
        showProviderFilter: mappingProviderIds.value.length > 1,
        showTrackNumber: false,
        emptyMessage:
          itemDetails.value?.provider === "library"
            ? $t("artist_no_library_tracks")
            : $t("artist_no_tracks"),
        loadPagedData: loadArtistTrackPage,
      };
    case "appears_on":
      return {
        ...listingDefaults(),
        labelKey: artistRows.definition("appears_on").labelKey,
        path: "artistappearson",
        showFavoritesOnlyFilter: false,
        showProviderFilter: false,
        sortListing: ListingType.ARTIST_APPEARS_ON,
        loadPagedData: loadAppearsOn,
      };
    case "discography":
      return {
        ...listingDefaults(),
        labelKey: "discography",
        path: "artistdiscography",
        sortListing: ListingType.ARTIST_DISCOGRAPHY,
        showAlbumTypeFilter: true,
        albumTypeFilterOptions: [...DISCOGRAPHY_TYPES],
        albumTypeOverride: linkedTypes,
        showFavoritesOnlyFilter: false,
        showProviderFilter: false,
        emptyMessage: $t("artist_row_empty"),
        loadPagedData: loadDiscography,
      };
    default:
      return undefined;
  }
});

const backToArtist = function () {
  const params = { provider: props.provider, itemId: props.itemId };
  goBack(
    router,
    route.name === AUDIOBOOK_ARTIST_LISTING_ROUTE
      ? {
          name: AUDIOBOOK_ARTIST_ROUTE,
          params: { ...params, role: route.params.role },
        }
      : { name: "artist", params },
  );
};

async function loadArtistTrackPage(
  params: LoadDataParams,
): Promise<MediaItemType[]> {
  const artist = itemDetails.value;
  if (!artist) return [];
  return await loadArtistTracks(
    artist,
    params.provider?.[0],
    params.search,
    params.limit,
    params.offset,
    params.sortField,
    params.sortDirection,
    params.favoritesOnly,
  );
}

useEscapeBack(backToArtist);

// the listing says which source it is on, a restored visit included, so the
// header and the empty text follow it without a load; only the release
// listings choose a source
const onProviderChange = function (provider?: string[]) {
  if (!config.value?.requireProviderSelection) return;
  activeSource.value = provider?.[0];
};

/** Shared shape of the listings; every case overrides what differs. */
function listingDefaults(): Omit<
  ListingConfig,
  "labelKey" | "path" | "loadPagedData" | "sortListing"
> {
  return {
    itemtype: "artistalbums",
    showAlbumTypeFilter: false,
    showFavoritesOnlyFilter: true,
    showProviderFilter: true,
    showTrackNumber: true,
    providerFilterOptions: mappingProviderIds.value,
  };
}

/**
 * The source selector of a release listing: the same sources the row's picker
 * on the artist page offers, starting on the one feeding it there. A provider
 * artist has only its own catalog, so it gets no selector at all.
 */
function sourceSelection(rowId: "albums" | "singles_eps") {
  const artist = itemDetails.value;
  if (artist?.provider !== "library") return { showProviderFilter: false };
  return {
    requireProviderSelection: true,
    libraryFilterOption: true,
    providerFilterOptions: artistRows
      .sources(rowId, artist)
      .filter((source) => source !== "library" && source !== "auto"),
    defaultProvider: rowDefaultSource(rowId, artist),
    providerOverride: carriedSource(rowId),
  };
}

/**
 * The source a release listing falls back to: the row's own. An automatic row
 * is worked out on the artist page, whose "view all" carries it in, so here it
 * starts on the library.
 */
function rowDefaultSource(
  rowId: "albums" | "singles_eps",
  artist: Artist,
): RowSource {
  return artistRows.resolveSource(rowId, artist) ?? "library";
}

/**
 * The sort a release listing starts on: a music service's releases newest
 * first, the order the service hands them over in and the one that scrolls on
 * past the first of them; the library's in the listing's own default order.
 */
function releasesDefaultSort(provider: string[] | undefined) {
  const onLibrary =
    itemDetails.value?.provider === "library" &&
    (provider?.[0] ?? "library") === "library";
  return onLibrary
    ? undefined
    : `${SortField.RELEASE_DATE}:${SortDirection.DESC}`;
}

/** Reads the source and discography types a link carried in, off the url. */
function takeLinkedQuery() {
  const { source, [DISCOGRAPHY_TYPES_QUERY]: types, ...rest } = route.query;
  linkedSource = typeof source === "string" ? source : undefined;
  linkedTypes =
    typeof types === "string"
      ? validDiscographyTypes(types.split(","))
      : undefined;
  if (source !== undefined || types !== undefined) {
    router.replace({ query: rest });
  }
}

/**
 * The source a "view all" link carried in, when it is one the release listing
 * offers. The listing opens on it instead of the saved filter, without saving
 * it, so the user's own preference stays as it was.
 */
function carriedSource(rowId: "albums" | "singles_eps"): RowSource | undefined {
  const artist = itemDetails.value;
  if (!artist || linkedSource === undefined) {
    return undefined;
  }
  return artistRows.sources(rowId, artist).includes(linkedSource)
    ? linkedSource
    : undefined;
}

/** The artist's releases of one type, from the selected source and server page. */
async function loadArtistAlbumPage(
  rowId: "albums" | "singles_eps",
  params: LoadDataParams,
): Promise<MediaItemType[]> {
  if (!itemDetails.value) return [];
  const source =
    params.provider?.[0] ?? rowDefaultSource(rowId, itemDetails.value);
  activeSource.value = source;
  const rowTypes = ARTIST_RELEASE_TYPES[rowId];
  const albumTypes = params.albumType?.length
    ? rowTypes.filter((albumType) => params.albumType?.includes(albumType))
    : rowTypes;
  if (!albumTypes.length) return [];
  return await artistAlbumsBySource(itemDetails.value, source, {
    search: params.search,
    limit: params.limit,
    offset: params.offset,
    sortField: params.sortField,
    sortDirection: params.sortDirection,
    albumTypes,
    favoritesOnly: params.favoritesOnly,
  });
}

/**
 * Everything MusicBrainz credits to the artist, of the filtered types when any;
 * only a library artist has one.
 */
async function loadDiscography(
  params: LoadDataParams,
): Promise<MediaItemType[]> {
  const artist = itemDetails.value;
  if (artist?.provider !== "library") return [];
  const albumTypes = validDiscographyTypes(params.albumType);
  return await loadArtistDiscography(
    artist,
    albumTypes.length ? albumTypes : undefined,
    params.search,
    params.limit,
    params.offset,
    params.sortField,
    params.sortDirection,
  );
}

/** Albums the artist is credited on without being the album artist. */
async function loadAppearsOn(params: LoadDataParams): Promise<MediaItemType[]> {
  if (!itemDetails.value) return [];
  return await loadArtistAppearsOn(
    itemDetails.value,
    params.search,
    params.limit,
    params.offset,
    params.sortField,
    params.sortDirection,
  );
}
</script>

<template>
  <section ref="pageRoot" class="artist-details">
    <ArtistHero :item="itemDetails" @edit-rows="rowsEditorOpen = true" />

    <template v-if="itemDetails">
      <template v-for="rowId in visibleRows" :key="rowId">
        <!-- biography -->
        <DetailTextRow
          v-if="rowId === 'bio' && !!itemDetails.metadata?.description"
          :text="itemDetails.metadata.description!"
          :dialog-title="itemDetails.name"
          markdown
          @edit-rows="rowsEditorOpen = true"
        />

        <!-- top tracks -->
        <ArtistTopTracksRow
          v-else-if="
            rowId === 'top_tracks' &&
            sourceRowVisible('top_tracks', topTracksItems)
          "
          :artist="itemDetails"
          :tracks="topTracksItems"
          :source-label="topTracksSourceDisplay?.label"
          :source-domain="topTracksSourceDisplay?.domain"
          :source-options="sourceOptions('top_tracks')"
          :source-value="topTracksSource"
          :artist-track-count="artistTracksCount"
          :empty-message="$t('artist_row_empty')"
          @edit-rows="rowsEditorOpen = true"
          @select-source="(source) => selectRowSource('top_tracks', source)"
        />

        <ReleaseShelf
          v-else-if="
            rowId === 'playlists' &&
            sourceRowVisible('playlists', playlistItems)
          "
          :title="$t('playlists')"
          :source-label="playlistsSourceDisplay?.label"
          :source-domain="playlistsSourceDisplay?.domain"
          :source-options="sourceOptions('playlists')"
          :source-value="playlistsSource"
          :items="playlistItems"
          :empty-message="$t('artist_row_empty')"
          :parent-item="itemDetails"
          @edit-rows="rowsEditorOpen = true"
          @select-source="(source) => selectRowSource('playlists', source)"
        />

        <!-- albums -->
        <ReleaseShelf
          v-else-if="
            rowId === 'albums' && sourceRowVisible('albums', albumItems)
          "
          :title="$t('albums')"
          :source-label="albumsSourceDisplay?.label"
          :source-domain="albumsSourceDisplay?.domain"
          :source-options="sourceOptions('albums')"
          :source-value="albumsSelectedSource"
          :items="albumItems"
          :view-all-to="listingRoute('albums', albumsSource)"
          :item-count="albumsCount"
          :empty-message="albumsEmptyMessage"
          :parent-item="itemDetails"
          @edit-rows="rowsEditorOpen = true"
          @select-source="(source) => selectRowSource('albums', source)"
        />

        <!-- singles & EPs -->
        <ReleaseShelf
          v-else-if="
            rowId === 'singles_eps' &&
            sourceRowVisible('singles_eps', singleItems)
          "
          :title="$t('singles_eps')"
          :source-label="singlesSourceDisplay?.label"
          :source-domain="singlesSourceDisplay?.domain"
          :source-options="sourceOptions('singles_eps')"
          :source-value="singlesSelectedSource"
          :items="singleItems"
          :view-all-to="listingRoute('singles', singlesSource)"
          :item-count="singlesCount"
          :empty-message="singlesEmptyMessage"
          :parent-item="itemDetails"
          @edit-rows="rowsEditorOpen = true"
          @select-source="(source) => selectRowSource('singles_eps', source)"
        />

        <!-- appears on -->
        <ReleaseShelf
          v-else-if="rowId === 'appears_on' && showRow(appearsOnItems)"
          :title="$t('appears_on')"
          :meta="isPhone ? undefined : $t('appears_on_hint')"
          :items="appearsOnItems"
          :view-all-to="listingRoute('appears_on')"
          :item-count="appearsOnCount"
          :parent-item="itemDetails"
          @edit-rows="rowsEditorOpen = true"
        />

        <!-- discography (every release MusicBrainz lists, in the library or
             not), in two rows each showing the release types the user picked -->
        <ArtistDiscographyRow
          v-else-if="isDiscographyRow(rowId)"
          :row-id="rowId"
          :artist="itemDetails"
          :items="discographyRowItems[rowId]"
          :item-count="discographyRowCounts[rowId]"
          :show-heading="showsDiscographyHeading(rowId)"
          :class="{
            'mb-[16px] max-[600px]:mb-[8px]': discographyContinuesBelow(rowId),
          }"
          @edit-rows="rowsEditorOpen = true"
        />

        <!-- similar artists -->
        <ArtistSimilarShelf
          v-else-if="
            rowId === 'similar_artists' &&
            sourceRowVisible('similar_artists', similarArtistItems)
          "
          :items="similarArtistItems"
          :source-label="similarArtistsSourceDisplay?.label"
          :source-domain="similarArtistsSourceDisplay?.domain"
          :source-options="sourceOptions('similar_artists')"
          :source-value="similarArtistsSource"
          :empty-message="$t('artist_row_empty')"
          @edit-rows="rowsEditorOpen = true"
          @select-source="
            (source) => selectRowSource('similar_artists', source)
          "
        />

        <!-- audiobooks in library (library authors/narrators only) -->
        <ItemsListing
          v-else-if="
            rowId === 'audiobooks' &&
            !loading &&
            itemDetails.provider == 'library'
          "
          itemtype="artistaudiobooks"
          path="artistaudiobooks"
          :parent-item="itemDetails"
          :show-provider="true"
          :show-favorites-only-filter="false"
          :show-favorite="true"
          :show-provider-filter="true"
          :single-provider-filter="true"
          :provider-filter-options="mappingProviderIds"
          :show-album-type-filter="false"
          :show-refresh-button="false"
          :sort-listing="ListingType.ARTIST_AUDIOBOOKS"
          library-toolbar
          :show-count="false"
          detail-row
          :load-paged-data="loadArtistAudiobooks"
          :title="$t('audiobooks')"
          :subtitle="$t('in_library')"
          :empty-message="$t('artist_no_library_audiobooks')"
          :allow-collapse="true"
          :show-collapse-collections="true"
        />

        <!-- all audiobooks (full per-provider listing) -->
        <ItemsListing
          v-else-if="
            rowId === 'audiobooks_all' &&
            !loading &&
            audiobookSourceProviderIds.length > 0
          "
          itemtype="artistaudiobooks"
          path="artistallaudiobooks"
          :parent-item="itemDetails"
          :show-provider="false"
          :show-favorites-only-filter="false"
          :require-provider-selection="true"
          :provider-filter-options="audiobookSourceProviderIds"
          :show-refresh-button="false"
          :sort-listing="ListingType.ARTIST_AUDIOBOOKS"
          library-toolbar
          :show-count="false"
          detail-row
          :load-paged-data="loadAllAudiobooks"
          :title="$t('artist_all_audiobooks')"
          :subtitle="$t('on_provider', [activeAudiobookProvider])"
          :allow-collapse="true"
        />

        <!-- provider mapping details -->
        <DetailAdminCard v-else-if="rowId === 'provider_mappings'">
          <ProviderDetails :item-details="itemDetails" />
        </DetailAdminCard>

        <!-- media images -->
        <DetailAdminCard
          v-else-if="
            rowId === 'artwork' &&
            itemDetails.provider == 'library' &&
            itemDetails.metadata?.images
          "
        >
          <MediaItemImages
            v-model="itemDetails.metadata.images"
            @update:model-value="UpdateItemInDb"
          />
        </DetailAdminCard>
      </template>
    </template>
    <RowsEditor
      v-if="itemDetails"
      v-model:open="rowsEditorOpen"
      :item="itemDetails"
      :registry="artistRows"
      :available-ids="availableRows"
      :row-meta="rowMeta"
      :subtitle="$t('edit_rows_subtitle')"
      round-avatar
    />
    <br />
  </section>
</template>

<script setup lang="ts">
import ArtistDiscographyRow from "@/components/artist/ArtistDiscographyRow.vue";
import ArtistHero from "@/components/artist/ArtistHero.vue";
import {
  artistRows,
  availableArtistRowIds,
  type ArtistRowId,
} from "@/components/artist/artistRows";
import ArtistSimilarShelf from "@/components/artist/ArtistSimilarShelf.vue";
import ArtistTopTracksRow from "@/components/artist/ArtistTopTracksRow.vue";
import { isDiscographyRow } from "@/components/artist/discographyRows";
import DetailAdminCard from "@/components/details/DetailAdminCard.vue";
import DetailTextRow from "@/components/details/DetailTextRow.vue";
import ReleaseShelf from "@/components/details/ReleaseShelf.vue";
import {
  rowSourceOptions,
  type RowSource,
  type SourceOption,
} from "@/components/details/rowRegistry";
import RowsEditor from "@/components/details/RowsEditor.vue";
import ItemsListing, { LoadDataParams } from "@/components/ItemsListing.vue";
import MediaItemImages from "@/components/MediaItemImages.vue";
import ProviderDetails from "@/components/ProviderDetails.vue";
import { artistProvidersForFeature } from "@/components/artist/artistData";
import {
  AUDIOBOOK_ARTIST_LISTING_ROUTE,
  AUDIOBOOK_ARTIST_ROUTE,
  audiobookArtistRole,
  isAuthorOrNarrator,
} from "@/helpers/author_narrator";
import { useArtistRowData } from "@/composables/useArtistRowData";
import { useDiscographyRows } from "@/composables/useDiscographyRows";
import { useDetailItemUpdates } from "@/composables/useDetailItemUpdates";
import { useHistoryScrollRestore } from "@/composables/useHistoryScrollRestore";
import { api } from "@/plugins/api";
import {
  ArtistType,
  ListingType,
  MediaType,
  ProviderFeature,
  Scope,
  type Artist,
} from "@/plugins/api/interfaces";
import { authManager } from "@/plugins/auth";
import { isPhoneSizedScreen } from "@/plugins/breakpoint";
import { $t } from "@/plugins/i18n";
import { computed, ref, watch } from "vue";
import { useRoute, useRouter, type RouteLocationRaw } from "vue-router";

export interface Props {
  itemId: string;
  provider: string;
}
const props = defineProps<Props>();
const route = useRoute();
const router = useRouter();

const itemDetails = ref<Artist>();
const loading = ref(false);
const rowsEditorOpen = ref(false);
const pageRoot = ref<HTMLElement>();
const scrollRestore = useHistoryScrollRestore(pageRoot);

const isPhone = computed(() => isPhoneSizedScreen());

const isAudiobookArtist = computed(
  () => !!itemDetails.value && isAuthorOrNarrator(itemDetails.value),
);

// the rows the page can render for this artist; the editor lists the same set
const availableRows = computed(() =>
  availableArtistRowIds(
    isAudiobookArtist.value,
    authManager.hasScope(Scope.LIBRARY_MANAGE),
  ).filter(rowApplies),
);

// reads the user's preferences from the store, so the page follows the editor
const visibleRows = computed(() => {
  const { order, hidden } = artistRows.resolve(availableRows.value);
  return order.filter((rowId) => !hidden.has(rowId));
});

const {
  playlistItems,
  playlistsSource,
  playlistsSourceDisplay,
  artistTracks,
  artistTracksCount,
  topTracksItems,
  albumItems,
  singleItems,
  albumsCount,
  singlesCount,
  appearsOnItems,
  appearsOnCount,
  discographyItems,
  discographyCount,
  discographySecondItems,
  discographySecondCount,
  similarArtistItems,
  albumsMeta,
  albumsSource,
  singlesSource,
  albumsSelectedSource,
  singlesSelectedSource,
  topTracksSource,
  similarArtistsSource,
  albumsSourceDisplay,
  singlesSourceDisplay,
  topTracksSourceDisplay,
  similarArtistsSourceDisplay,
} = useArtistRowData(itemDetails, visibleRows);

// the sources a row's badge can switch between, so the picker matches the rows
// editor without opening it
const sourceOptions = (rowId: ArtistRowId): SourceOption[] =>
  itemDetails.value
    ? rowSourceOptions(artistRows, rowId, itemDetails.value)
    : [];

/** Switch a row's source from its badge; the page reloads that row's data. */
function selectRowSource(rowId: ArtistRowId, source: RowSource) {
  artistRows.setSource(rowId, source);
}

const {
  rowItems: discographyRowItems,
  showsHeading: showsDiscographyHeading,
  continuesBelow: discographyContinuesBelow,
  meta: discographyMeta,
} = useDiscographyRows(
  visibleRows,
  {
    discography: discographyItems,
    discography_second: discographySecondItems,
  },
  {
    discography: discographyCount,
    discography_second: discographySecondCount,
  },
);
const discographyRowCounts = computed(() => ({
  discography: discographyCount.value,
  discography_second: discographySecondCount.value,
}));

// an empty release row explains the library case; from a provider source the
// badge already names it, so a neutral line is enough
const albumsEmptyMessage = computed(() =>
  albumsSource.value === "library"
    ? $t("artist_no_library_albums")
    : $t("artist_row_empty"),
);
const singlesEmptyMessage = computed(() =>
  singlesSource.value === "library"
    ? $t("artist_no_library_singles")
    : $t("artist_row_empty"),
);

// how much each row currently holds, for the editor's per-row meta line (it
// adds the source itself)
const rowMeta = computed<Partial<Record<ArtistRowId, string>>>(() => ({
  top_tracks: artistTracksCount.value
    ? topTracksMeta(artistTracksCount.value)
    : undefined,
  albums: albumsMeta.value,
  singles_eps: singlesCount.value ? String(singlesCount.value) : undefined,
  appears_on:
    appearsOnCount.value === undefined
      ? $t("appears_on_hint")
      : `${appearsOnCount.value} · ${$t("appears_on_hint")}`,
  discography: discographyMeta("discography"),
  discography_second: discographyMeta("discography_second"),
}));

// library audiobooks can be filtered to the providers the artist is mapped to
const mappingProviderIds = computed(() => [
  ...new Set(
    (itemDetails.value?.provider_mappings || []).map(
      (mapping) => mapping.provider_instance,
    ),
  ),
]);

// unique providers the artist is mapped to that can supply the full
// per-provider audiobook listing. each entry keeps the artist's id on that
// provider so the backend can be queried directly for its complete catalog.
const audiobookSourceMappings = computed(() => {
  const feature =
    itemDetails.value?.artist_type === ArtistType.AUTHOR
      ? ProviderFeature.AUTHOR_AUDIOBOOKS
      : ProviderFeature.NARRATOR_AUDIOBOOKS;
  const seen = new Set<string>();
  const mappings: { provider_instance: string; item_id: string }[] = [];
  for (const mapping of itemDetails.value?.provider_mappings || []) {
    if (seen.has(mapping.provider_instance)) continue;
    const provider = api.providers[mapping.provider_instance];
    if (!provider?.supported_features.includes(feature)) continue;
    seen.add(mapping.provider_instance);
    mappings.push({
      provider_instance: mapping.provider_instance,
      item_id: mapping.item_id,
    });
  }
  // first entry is the default source: sort by provider name to match the
  // (alphabetically sorted) order shown in the provider selector.
  return mappings.sort((a, b) =>
    (api.providers[a.provider_instance]?.name || "").localeCompare(
      api.providers[b.provider_instance]?.name || "",
    ),
  );
});

const audiobookSourceProviderIds = computed(() =>
  audiobookSourceMappings.value.map((mapping) => mapping.provider_instance),
);

const activeAudiobookProvider = computed(
  () => api.providers[audiobookSourceProviderIds.value[0]]?.name || "",
);

const loadItemDetails = async function () {
  const { itemId, provider } = props;
  // the previous artist must not stay actionable under the new route
  itemDetails.value = undefined;
  loading.value = true;
  const artist = await api.getArtist(itemId, provider);
  // a slower response for a previous artist must not replace the current one
  if (itemId !== props.itemId || provider !== props.provider) return;
  itemDetails.value = artist;
  loading.value = false;
};

watch(
  () => [props.itemId, props.provider],
  ([itemId]) => {
    if (itemId) loadItemDetails();
  },
  { immediate: true },
);

// an author or narrator opened through a plain artist link moves to the
// audiobooks section, so the navigation shows where the user is
watch(itemDetails, (artist) => {
  const role = artist && audiobookArtistRole(artist);
  if (!role || route.name !== "artist") return;
  router.replace({
    name: AUDIOBOOK_ARTIST_ROUTE,
    params: { ...route.params, role },
    query: route.query,
  });
});

// a new artist starts at the top of the page; anything else (a favorite
// toggle, a metadata update) leaves the page where the user left it
watch(
  () => itemDetails.value?.uri,
  () => {
    if (scrollRestore.returning()) return;
    document.querySelector(".content-section")?.scrollTo({ top: 0 });
  },
);

useDetailItemUpdates(itemDetails, {
  get providerItem() {
    return { ...props, mediaType: MediaType.ARTIST };
  },
});

const loadArtistAudiobooks = async function (params: LoadDataParams) {
  const artist = itemDetails.value;
  if (!artist) return [];
  const providerMapping = params.provider?.[0]
    ? artist.provider_mappings.find(
        (mapping) => mapping.provider_instance === params.provider?.[0],
      )
    : undefined;
  if (params.provider?.[0] && !providerMapping) return [];
  return await api.getArtistAudiobooks(
    providerMapping?.item_id ?? artist.item_id,
    providerMapping?.provider_instance ?? artist.provider,
    artist.artist_type,
    true,
    params.collapseCollections,
    params.search,
    params.limit,
    params.offset,
    params.sortField,
    params.sortDirection,
    params.provider?.[0],
  );
};

const loadAllAudiobooks = async function (params: LoadDataParams) {
  if (!itemDetails.value) return [];
  const mappings = audiobookSourceMappings.value;
  const providerId = params.provider?.[0] ?? mappings[0]?.provider_instance;
  const source = mappings.find((m) => m.provider_instance === providerId);
  if (!source) return [];
  return await api.getArtistAudiobooks(
    source.item_id,
    source.provider_instance,
    itemDetails.value.artist_type,
    undefined,
    params.collapseCollections,
    params.search,
    params.limit,
    params.offset,
    params.sortField,
    params.sortDirection,
    providerId,
  );
};

const UpdateItemInDb = async function () {
  if (!itemDetails.value) return;
  itemDetails.value = await api.sendCommand("music/artists/update", {
    item_id: itemDetails.value.item_id,
    update: itemDetails.value,
    overwrite: true,
  });
};

/** Whether the artist can have the row at all: some rows are library-only. */
function rowApplies(rowId: ArtistRowId): boolean {
  const isLibraryItem = itemDetails.value?.provider === "library";
  switch (rowId) {
    case "playlists":
      return (
        !!itemDetails.value &&
        artistProvidersForFeature(
          itemDetails.value,
          ProviderFeature.ARTIST_PLAYLISTS,
        ).length > 0
      );
    case "appears_on":
    case "audiobooks":
      return isLibraryItem;
    case "discography":
    case "discography_second":
      return isLibraryItem;
    case "audiobooks_all":
      return audiobookSourceProviderIds.value.length > 0;
    case "artwork":
      return isLibraryItem && !!itemDetails.value?.metadata?.images;
    default:
      return true;
  }
}

/** The top tracks row's track count; only a library artist's are in the library. */
function topTracksMeta(count: number): string {
  return itemDetails.value?.provider === "library"
    ? $t("n_in_library", { count })
    : $t("n_tracks", count, { named: { count } });
}

/** A row is rendered while it loads and once it has something to show. */
function showRow(items?: unknown[]): boolean {
  return items === undefined || items.length > 0;
}

/**
 * A source-backed row stays rendered while it loads, when it has items, or when
 * it is empty but offers more than one source: its picker (and a release row's
 * "See all") must not vanish and strand the user on a source that came up empty.
 */
function sourceRowVisible(rowId: ArtistRowId, items?: unknown[]): boolean {
  return showRow(items) || hasSourcePicker(rowId);
}

/** Whether the row offers more than one source, i.e. an inline source picker. */
function hasSourcePicker(rowId: ArtistRowId): boolean {
  if (!itemDetails.value) return false;
  return artistRows.sources(rowId, itemDetails.value).length > 1;
}

/** The "View all" target of a shelf, opened on the source the shelf shows when it has one. */
function listingRoute(
  listing: string,
  source?: RowSource,
): RouteLocationRaw | undefined {
  if (!itemDetails.value) return undefined;
  const params = {
    provider: itemDetails.value.provider,
    itemId: itemDetails.value.item_id,
    listing,
  };
  const role = audiobookArtistRole(itemDetails.value);
  return {
    name: role ? AUDIOBOOK_ARTIST_LISTING_ROUTE : "artistlisting",
    params: role ? { ...params, role } : params,
    query: source ? { source } : undefined,
  };
}
</script>

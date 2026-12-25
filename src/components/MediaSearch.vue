<template>
  <div class="media-search">
    <Popover :open="panelOpen">
      <PopoverAnchor ref="anchorRef">
        <SearchInput
          :id="inputId"
          v-model="query"
          clearable
          :placeholder="placeholder || $t('type_to_search')"
          :aria-label="$t('search')"
          enterkeyhint="search"
          @focus="dismissed = false"
          @pointerdown="dismissed = false"
          @keydown.enter="onEnterKey"
          @keydown.down="focusFirstResult"
        >
          <template #append>
            <FacetedFilter
              v-if="showMediaTypeFilter"
              v-model="selectedMediaTypes"
              :title="$t('media_type')"
              :options="mediaTypeOptions"
              align="end"
              @update:open="onMediaTypeFilterOpenChange"
            >
              <template #trigger>
                <InputGroupButton
                  type="button"
                  class="media-search-type-trigger"
                  :title="$t('media_type')"
                  :aria-label="$t('media_type')"
                >
                  <ListFilter class="size-4" />
                  <span
                    v-if="selectedMediaTypes.length"
                    class="media-search-type-count"
                  >
                    {{ selectedMediaTypes.length }}
                  </span>
                </InputGroupButton>
              </template>
            </FacetedFilter>
            <InputGroupButton
              type="button"
              variant="default"
              class="mr-1"
              :disabled="!queryActive"
              @mousedown.prevent
              @click="submit"
            >
              {{ $t("search") }}
            </InputGroupButton>
          </template>
        </SearchInput>
      </PopoverAnchor>

      <PopoverContent
        class="media-search-results max-h-[min(18rem,var(--reka-popover-content-available-height))] w-(--reka-popover-trigger-width) overflow-y-auto p-1"
        align="start"
        :side="panelSide"
        :side-offset="PANEL_OFFSET"
        :avoid-collisions="false"
        @open-auto-focus.prevent
        @close-auto-focus.prevent
        @escape-key-down="dismissed = true"
        @focus-outside="onInteractOutside"
        @pointer-down-outside="onInteractOutside"
      >
        <button
          v-for="item in flatResults"
          :key="item.uri"
          ref="resultButtons"
          type="button"
          class="media-search-result"
          @click="onResultClick(item)"
          @keydown.down.prevent="focusNeighbourResult($event, 1)"
          @keydown.up.prevent="focusNeighbourResult($event, -1)"
        >
          <MediaItemThumb :item="item" :size="44" />
          <span class="media-search-result-text">
            <strong class="truncate">{{ item.name }}</strong>
            <small class="truncate">{{ itemSubtitle(item) }}</small>
          </span>
          <span class="flex shrink-0 items-center justify-center">
            <ProviderIcon
              :domain="getListItemProviderIconDomain(item)"
              :size="18"
            />
          </span>
        </button>
        <p v-if="!activeSearchTerm" class="media-search-note">
          {{ $t("command_center_press_enter") }}
        </p>
        <p v-else-if="loading" class="media-search-note">
          {{ $t("searching") }}
        </p>
        <p v-else-if="flatResults.length === 0" class="media-search-note">
          {{ $t("no_content") }}
        </p>
      </PopoverContent>
    </Popover>

    <div
      v-if="showProviderFilter && providerTargets.length"
      class="media-search-filters"
    >
      <FacetedFilter
        v-model="selectedProviders"
        :title="$t('search_sources')"
        :options="providerOptions"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import FacetedFilter from "@/components/FacetedFilter.vue";
import MediaItemThumb from "@/components/MediaItemThumb.vue";
import ProviderIcon from "@/components/ProviderIcon.vue";
import { InputGroupButton } from "@/components/ui/input-group";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from "@/components/ui/popover";
import { SearchInput } from "@/components/ui/search-input";
import {
  LIBRARY_SEARCH_TARGET,
  SEARCHABLE_MEDIA_TYPES,
  useProgressiveSearch,
} from "@/composables/useProgressiveSearch";
import { collectionLabelKey } from "@/helpers/collection";
import { isImeComposition } from "@/helpers/keyboard";
import { getArtistsString } from "@/helpers/utils";
import { getListItemProviderIconDomain } from "@/plugins/api/helpers";
import {
  MediaType,
  type MediaItemTypeOrItemMapping,
} from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { store } from "@/plugins/store";
import { ListFilter } from "@lucide/vue";
import { unrefElement, useElementBounding, useWindowSize } from "@vueuse/core";
import {
  computed,
  ref,
  useTemplateRef,
  watch,
  type ComponentPublicInstance,
} from "vue";

const PANEL_OFFSET = 4;
const PANEL_MAX_HEIGHT = 288;

export interface Props {
  // media types this search can return (also the media type filter options)
  allowedMediaTypes?: MediaType[];
  // media types selected when the component mounts
  defaultSelectedMediaTypes?: MediaType[];
  // show the media type filter (default: when more than one type is allowed)
  showMediaTypeFilter?: boolean;
  // show the provider filter (library + available providers)
  showProviderFilter?: boolean;
  // per-target result limit per media type
  limit?: number;
  // hide these items from the results (e.g. items already selected)
  excludeUris?: string[];
  placeholder?: string;
  minLength?: number;
  inputId?: string;
}

const props = withDefaults(defineProps<Props>(), {
  allowedMediaTypes: () => SEARCHABLE_MEDIA_TYPES,
  defaultSelectedMediaTypes: () => [],
  showMediaTypeFilter: undefined,
  showProviderFilter: false,
  limit: 8,
  excludeUris: () => [],
  placeholder: undefined,
  minLength: 2,
  inputId: undefined,
});

const emit = defineEmits<{
  (e: "select", item: MediaItemTypeOrItemMapping): void;
}>();

const query = ref("");
const selectedMediaTypes = ref<MediaType[]>(
  props.defaultSelectedMediaTypes.filter((mediaType) =>
    props.allowedMediaTypes.includes(mediaType),
  ),
);
const selectedProviders = ref<string[]>([]);
const anchorRef = ref<ComponentPublicInstance | null>(null);
const resultButtons = useTemplateRef<HTMLButtonElement[]>("resultButtons");
// Escape / an outside click hides the panel without clearing the query, so the
// query alone cannot decide whether it is open. Refocusing or clicking the field
// brings it back, as does editing the query (see the watcher below).
const dismissed = ref(false);

const { activeSearchTerm, loading, providerTargets, search, filteredItems } =
  useProgressiveSearch({
    mediaTypes: selectedMediaTypes,
    providers: selectedProviders,
    allowedMediaTypes: props.allowedMediaTypes,
    limits: { single: props.limit, multi: props.limit },
  });

const showMediaTypeFilter = computed(
  () => props.showMediaTypeFilter ?? props.allowedMediaTypes.length > 1,
);

const mediaTypeOptions = computed(() =>
  props.allowedMediaTypes.map((mediaType) => ({
    label: $t(mediaType + "s"),
    value: mediaType,
  })),
);

const providerOptions = computed(() => [
  { label: $t("library"), value: LIBRARY_SEARCH_TARGET },
  ...providerTargets.value.map((target) => ({
    label: target.name,
    value: target.id,
  })),
]);

const queryActive = computed(
  () => query.value.trim().length >= props.minLength,
);
const panelOpen = computed(() => queryActive.value && !dismissed.value);

const { top: anchorTop, bottom: anchorBottom } = useElementBounding(anchorRef);
const { height: viewportHeight } = useWindowSize();
const panelSide = computed<"top" | "bottom">(() => {
  const below = viewportHeight.value - anchorBottom.value - PANEL_OFFSET;
  const above = anchorTop.value - PANEL_OFFSET;
  return below < PANEL_MAX_HEIGHT && above > below ? "top" : "bottom";
});

// Focus or a click elsewhere hides the panel, but not one on the search field.
function onInteractOutside(event: CustomEvent<{ originalEvent: Event }>) {
  const target = event.detail.originalEvent.target;
  const anchor = unrefElement(anchorRef);
  if (target instanceof Node && anchor?.contains(target)) {
    event.preventDefault();
    return;
  }
  dismissed.value = true;
}

// Tab can't reach the portalled results, so the arrow keys move into them.
function focusFirstResult(event: KeyboardEvent) {
  const first =
    resultButtons.value?.[0]?.parentElement?.querySelector("button");
  if (!first || isImeComposition(event)) return;
  event.preventDefault();
  first.focus();
}

function focusNeighbourResult(event: KeyboardEvent, step: 1 | -1) {
  const current = event.currentTarget as HTMLElement;
  const neighbour =
    step === 1 ? current.nextElementSibling : current.previousElementSibling;
  if (neighbour instanceof HTMLButtonElement) neighbour.focus();
  else if (step === -1)
    unrefElement(anchorRef)?.querySelector("input")?.focus();
}

// The results show no provider information, so the same item returned by
// multiple providers reads as a plain duplicate: collapse by name (and
// artist), keeping the first occurrence - the library one, as the engine
// merges library results first. Same-named playlists are genuinely
// different lists, same-named artists are different people and same-named
// collections different folders, so none is ever collapsed.
const NAME_DEDUPE_EXEMPT_TYPES = new Set<MediaType>([
  MediaType.PLAYLIST,
  MediaType.ARTIST,
  MediaType.COLLECTION,
]);

const dedupeKey = (item: MediaItemTypeOrItemMapping): string | null => {
  if (!item.name || NAME_DEDUPE_EXEMPT_TYPES.has(item.media_type)) return null;
  const artist =
    "artists" in item ? item.artists[0]?.name.toLowerCase() || "" : "";
  return `${item.media_type}:${item.name.toLowerCase()}:${artist}`;
};

// merged results as one flat list: the selected (or allowed) media types in
// their fixed order, minus the excluded items and provider duplicates
const flatResults = computed<MediaItemTypeOrItemMapping[]>(() => {
  const mediaTypes = selectedMediaTypes.value.length
    ? selectedMediaTypes.value
    : props.allowedMediaTypes;
  const excluded = new Set(props.excludeUris);
  const items: MediaItemTypeOrItemMapping[] = [];
  for (const mediaType of props.allowedMediaTypes) {
    if (!mediaTypes.includes(mediaType)) continue;
    items.push(...filteredItems(mediaType));
  }
  const seen = new Set<string>();
  return items.filter((item) => {
    if (excluded.has(item.uri)) return false;
    const key = dedupeKey(item);
    if (!key) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
});

const itemSubtitle = function (item: MediaItemTypeOrItemMapping) {
  const label = $t(
    item.media_type === MediaType.COLLECTION
      ? collectionLabelKey(item)
      : item.media_type,
  );
  const artists =
    "artists" in item && item.artists.length
      ? getArtistsString(item.artists)
      : "";
  return artists ? `${label} • ${artists}` : label;
};

const onResultClick = function (item: MediaItemTypeOrItemMapping) {
  emit("select", item);
  // picking a result completes the search: clear the query, which also
  // closes the results panel (ready for the next search)
  query.value = "";
};

const submit = function () {
  if (!queryActive.value) return;
  dismissed.value = false;
  // put the on-screen keyboard away so it does not cover the results
  if (store.isTouchscreen)
    unrefElement(anchorRef)?.querySelector("input")?.blur();
  search(query.value.trim());
};

// the results panel would cover the filter's options, so it steps aside while
// the filter is open and comes back, filtered, when it closes
const onMediaTypeFilterOpenChange = function (open: boolean) {
  dismissed.value = open;
};

const onEnterKey = function (event: KeyboardEvent) {
  if (isImeComposition(event)) return;
  // keep an enclosing form from submitting
  event.preventDefault();
  submit();
};

watch(query, () => {
  dismissed.value = false;
  // results belong to the submitted term: drop them (and any late responses)
  // as soon as the query no longer matches it
  if (activeSearchTerm.value && query.value.trim() !== activeSearchTerm.value)
    search("");
});
</script>

<style scoped>
.media-search {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.media-search-filters {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.media-search-type-trigger {
  gap: 4px;
}

.media-search-type-count {
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 8px;
  font-size: 0.7rem;
  line-height: 16px;
  text-align: center;
  background: rgba(var(--v-theme-on-surface), 0.12);
}

.media-search-results {
  overscroll-behavior: contain;
}

.media-search-result {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 8px;
  border-radius: 6px;
  text-align: left;
  cursor: pointer;
}

.media-search-result:hover,
.media-search-result:focus-visible {
  background-color: rgba(var(--v-theme-on-surface), 0.06);
}

.media-search-result-text {
  display: flex;
  min-width: 0;
  flex-direction: column;
}

.media-search-result-text small {
  opacity: 0.7;
}

.truncate {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.media-search-note {
  padding: 12px 8px;
  font-size: 0.875rem;
  opacity: 0.7;
}
</style>

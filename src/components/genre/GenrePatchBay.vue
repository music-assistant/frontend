<template>
  <section @keydown.esc="clearSelection">
    <div :class="bodyPadding" class="space-y-4 pt-4">
      <DetailSectionTitle
        :title="$t('genre_manage.patchbay_title')"
        :meta="$t('genre_manage.patchbay_tag_count', { count: total }, total)"
      />

      <TooltipProvider :delay-duration="TOOLTIP_DELAY_MS">
        <!-- A column of subgenres would sit between the tags and the genre. -->
        <div
          ref="bay"
          class="group/bay relative isolate"
          :class="[
            vertical
              ? 'flex flex-col gap-y-12'
              : showInspector
                ? 'grid grid-cols-[minmax(0,1fr)_13rem_minmax(0,1fr)] grid-rows-[auto_1fr] gap-x-12'
                : 'grid grid-cols-[1fr_13rem_1fr] grid-rows-[auto_1fr] gap-x-16',
            { 'cursor-grabbing select-none': drag },
          ]"
          :data-dragging="!!drag"
        >
          <GenrePatchBayCables
            layer="back"
            :vertical="vertical"
            :cables="fanOutCables"
            @select="selectTag"
            @hover="hovered = $event"
          />

          <div
            class="relative z-10 flex min-w-0 flex-col gap-2"
            :class="vertical ? 'order-3' : ''"
          >
            <h3 :class="labelClass">{{ $t("genre_manage.patchbay_tags") }}</h3>
            <GenrePlugInSearch
              :class="vertical ? 'order-1' : 'order-1 ml-auto w-full max-w-64'"
              :genre-id="genreId"
              :vertical="vertical"
              @pick="plugCandidate = $event"
              @press="pressCandidate"
            />
            <p
              v-if="!loading && !tags.length"
              class="m-0 text-sm text-muted-foreground"
              :class="vertical ? '' : 'text-right'"
            >
              {{ $t("genre_manage.patchbay_empty") }}
            </p>
            <GenrePatchBaySources
              :tags="tags"
              :visible="visible"
              :hidden-count="hiddenCount"
              :total="total"
              :has-more="hasMore"
              :genre-id="genreId"
              :genre-name="genre.name"
              :selected-tag="selection?.kind === 'tag' ? selection.id : null"
              :hot-tags="hot?.tags ?? null"
              :hovered="hovered"
              :tag-summary="tagSummary"
              :vertical="vertical"
              @click="onTagClick"
              @press="(event, tag) => press(event, tag, false)"
              @hover="hovered = $event"
              @pick="pickFromOverflow"
              @show-more="showMore"
              @open-list="emit('openList')"
            />
          </div>

          <!-- its own row, so the node stays centred on the plugged source genres -->
          <GenrePatchBayUnused
            v-if="unusedAliases.length"
            class="relative z-10"
            :class="
              vertical ? VERTICAL_UNUSED_CLASS : 'col-start-1 row-start-2 mt-2'
            "
            :aliases="unusedAliases"
            @remove="aliasToRemove = $event"
          />

          <GenrePatchBayNode
            :genre="genre"
            :vertical="vertical"
            :class="vertical ? 'order-2' : ''"
          />

          <!-- keeps the inspector next to the genres while the node stays centred -->
          <div
            :class="
              showInspector
                ? 'row-span-2 flex min-w-0 items-start gap-x-12'
                : 'contents'
            "
          >
            <GenrePatchBayFanOut
              v-if="!vertical || fanOut.length"
              :entries="fanOut"
              :genres="fanOutGenreObjects"
              :selected-key="selection?.kind === 'genre' ? selection.id : null"
              :hot-keys="hot?.genres ?? null"
              :vertical="vertical"
              :class="vertical ? 'order-1' : '-ml-3 row-span-2 max-w-72'"
              @pick="onGenreClick"
            />

            <!-- on a phone it is the last row, under the source genres -->
            <GenrePatchBayInspector
              v-if="showInspector || vertical"
              :class="
                vertical ? VERTICAL_INSPECTOR_CLASS : SIDE_INSPECTOR_CLASS
              "
              :mode="barMode"
              :text="barText"
              :can-keep-current="!!plugCandidate?.genres.length"
              :can-unplug="selectionCanUnplug"
              :genre-id="genreId"
              :genre-name="genre.name"
              :tags="tags"
              :visible-tags="visible"
              :fan-out="fanOut"
              :unused-count="unusedAliases.length"
              :selection="selection"
              @add="plugIn(true)"
              @move="plugIn(false)"
              @cancel="plugCandidate = null"
              @unplug="selection && openUnplug(selection.id)"
              @open="selection && openGenre(selection.id)"
              @open-genre="openGenre"
              @select-tag="selectTag"
            />
          </div>

          <GenrePatchBayCables
            layer="front"
            :vertical="vertical"
            :cables="mainCables"
            :drag="drag"
            @select="selectTag"
            @hover="hovered = $event"
          />
        </div>
      </TooltipProvider>

      <GenrePatchBayActions
        v-if="!showInspector && !vertical"
        :text="barText"
        :mode="barMode"
        :can-keep-current="!!plugCandidate?.genres.length"
        :can-unplug="selectionCanUnplug"
        @add="plugIn(true)"
        @move="plugIn(false)"
        @cancel="plugCandidate = null"
        @unplug="selection && openUnplug(selection.id)"
        @open="selection && openGenre(selection.id)"
      />
      <GenrePatchBayLegend
        :genre-id="genre.item_id"
        :genre-name="genre.name"
        :tags="tags"
        :unused-aliases="unusedAliases"
        :inherited="inherited"
        :vertical="vertical"
        class="border-t pt-4"
      />
    </div>

    <UnplugTagDialog
      v-model:open="unplugOpen"
      :tag="unplugTag"
      :genre-id="genre.item_id"
      :genre-name="genre.name"
      :initial-target-id="unplugTargetId"
      @done="refresh"
    />
    <RemoveAliasDialog
      :model-value="!!aliasToRemove"
      :alias="aliasToRemove"
      :genre-item-id="genre.item_id"
      :genre-name="genre.name"
      @update:model-value="aliasToRemove = null"
      @removed="refresh"
    />
  </section>
</template>

<script setup lang="ts">
import DetailSectionTitle from "@/components/details/DetailSectionTitle.vue";
import GenrePatchBayActions from "@/components/genre/GenrePatchBayActions.vue";
import GenrePatchBayCables from "@/components/genre/GenrePatchBayCables.vue";
import GenrePatchBayFanOut from "@/components/genre/GenrePatchBayFanOut.vue";
import GenrePatchBayInspector from "@/components/genre/GenrePatchBayInspector.vue";
import GenrePatchBayLegend from "@/components/genre/GenrePatchBayLegend.vue";
import GenrePatchBayNode from "@/components/genre/GenrePatchBayNode.vue";
import GenrePatchBaySources from "@/components/genre/GenrePatchBaySources.vue";
import GenrePatchBayUnused from "@/components/genre/GenrePatchBayUnused.vue";
import GenrePlugInSearch from "@/components/genre/GenrePlugInSearch.vue";
import RemoveAliasDialog from "@/components/genre/RemoveAliasDialog.vue";
import UnplugTagDialog from "@/components/genre/UnplugTagDialog.vue";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useSectionBodyPadding } from "@/composables/useDetailAdminCard";
import { useBayOverflow } from "@/composables/useBayOverflow";
import { useBayJacks } from "@/composables/useBayJacks";
import { useBayTags } from "@/composables/useBayTags";
import { usePatchBayActions } from "@/composables/usePatchBayActions";
import { usePatchBayCables } from "@/composables/usePatchBayCables";
import { usePatchBayText } from "@/composables/usePatchBayText";
import { useGenreThumbs } from "@/composables/useGenreThumbs";
import { fanOutGenres, type FanOutGenre } from "@/helpers/genre_patchbay";
import type { Genre, GenreTag } from "@/plugins/api/interfaces";
import { useMediaQuery } from "@vueuse/core";
import { computed, ref, useTemplateRef, watch } from "vue";

const TOOLTIP_DELAY_MS = 200;
const THUMB_GENRE_LIMIT = 8;
const LABEL_CLASS =
  "m-0 text-[13px] font-normal text-[rgba(var(--v-theme-on-surface),0.6)]";
// below md the bay turns upright: genres on top, the genre, then the tags
const VERTICAL_MAX_WIDTH_PX = 767;
// ties the inspector's order and comes first by DOM order; the margin
// brings the bay's gap down to the source column's
const VERTICAL_UNUSED_CLASS = "order-4 -mt-10";
// pulls up most of the row gap, and makes the buttons big enough to tap
const VERTICAL_INSPECTOR_CLASS =
  "order-4 -mt-8 border-t pt-4 [&_button]:min-h-10 [&_[data-row]]:min-h-10";
const SIDE_INSPECTOR_CLASS = "w-64 self-start border-l pl-6";
// from xl up the inspector sits right of the fan-out column
const INSPECTOR_MIN_WIDTH_PX = 1280;

const props = defineProps<{ genre: Genre }>();
const emit = defineEmits<{ reload: []; openList: [] }>();

const bodyPadding = useSectionBodyPadding();
const bay = useTemplateRef<HTMLElement>("bay");
const vertical = useMediaQuery(`(max-width: ${VERTICAL_MAX_WIDTH_PX}px)`);
const wide = useMediaQuery(`(min-width: ${INSPECTOR_MIN_WIDTH_PX}px)`);
const showInspector = computed(() => wide.value && !vertical.value);
const labelClass = computed(() => [
  LABEL_CLASS,
  vertical.value ? "" : "text-right",
]);
const aliasToRemove = ref<string | null>(null);

const {
  tags,
  total,
  unusedAliases,
  inherited,
  loading,
  load,
  hasMore,
  showMore,
  pin,
  unpinUnless,
} = useBayTags(
  () => props.genre.item_id,
  () => props.genre.uri,
);
const {
  selection,
  plugCandidate,
  barMode,
  selectionCanUnplug,
  unplugOpen,
  unplugTag,
  unplugTargetId,
  drag,
  press,
  pressCandidate,
  selectTag,
  clearSelection,
  openUnplug,
  onTagClick,
  onGenreClick,
  openGenre,
  plugIn,
  refresh,
} = usePatchBayActions({
  bay,
  genre: () => props.genre,
  tags,
  reloadTags: load,
  onChanged: () => emit("reload"),
});
const { genres: fanOutGenreObjects, load: loadFanOutGenres } = useGenreThumbs(
  () => props.genre.provider,
);

const genreId = computed(() => Number(props.genre.item_id));
const fanOut = computed(() => fanOutGenres(tags.value, genreId.value));
const { visible, hiddenCount } = useBayOverflow({
  tags,
  total,
  selection,
  vertical,
});
const hovered = ref<string | null>(null);
const jacks = useBayJacks(bay, [
  visible,
  fanOutGenreObjects,
  vertical,
  showInspector,
]);

// only the visible ones have cables, and their order gives the colours
const { hot, mainCables, fanOutCables } = usePatchBayCables({
  tags: visible,
  selection,
  jacks,
  genreId,
  vertical,
  hovered,
  hiddenCount,
});

// picking from the list only ever selects, it never toggles off
const pickFromOverflow = (tag: GenreTag) => {
  pin(tag);
  if (selection.value?.id !== tag.tag) selectTag(tag.tag);
};
watch(selection, (picked) =>
  unpinUnless(picked?.kind === "tag" ? picked.id : null),
);

const { tagSummary, barText } = usePatchBayText({
  genreName: () => props.genre.name,
  tags,
  fanOut,
  selection,
  plugCandidate,
});

watch(fanOut, (entries) =>
  loadFanOutGenres(
    entries.slice(0, THUMB_GENRE_LIMIT).map((entry) => entry.genre.genre_id),
  ),
);
</script>

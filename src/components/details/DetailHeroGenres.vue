<template>
  <div
    v-if="genres.length"
    class="detail-hero-genres flex max-w-full min-w-0 flex-col [align-items:inherit] gap-0.5 text-[14px] text-white/85 [text-shadow:0_1px_6px_rgba(0,0,0,0.5)]"
  >
    <!-- at most two lines, so the genres stay beside the rest and never push
         the title up; the whole list opens in a dialog. Clipped rather than
         hidden: a hidden box still scrolls to a focused name, and the margin
         leaves room for the focus ring. Blink drops the ellipsis of a
         right-aligned clamp, and a clamped list fills its column anyway -->
    <p
      ref="list"
      class="detail-hero-genres__list m-0 max-w-full [display:-webkit-box] [overflow:clip] [overflow-clip-margin:4px] [overflow-wrap:anywhere] [-webkit-box-orient:vertical] [-webkit-line-clamp:2] [line-clamp:2]"
      :class="{ 'text-left': isClamped }"
    >
      <!-- the names flow as text, so a long one wraps onto the next line
           instead of taking a line to itself; a button would keep each name in
           one box. The comma stays with the genre before it. Space acts on
           release, as on a native button, so holding it does not repeat -->
      <template v-for="(genre, index) in genres" :key="genre.item_id">
        <template v-if="index > 0">{{ " " }}</template>
        <span
          v-hold="(e: Event) => onHold(e, genre)"
          role="button"
          tabindex="0"
          :class="['detail-hero-genres__genre cursor-pointer', LINK_CLASSES]"
          :inert="index >= visibleCount"
          :title="sourceText(genre) || undefined"
          @click="(e: MouseEvent) => genreClick(e, genre)"
          @keydown.enter.prevent="(e: KeyboardEvent) => genreKey(e, genre)"
          @keydown.space.prevent
          @keyup.space.prevent="(e: KeyboardEvent) => genreKey(e, genre)"
          @contextmenu.prevent="(e: MouseEvent) => showGenreMenu(e, genre)"
          @touchstart.passive="onTouchStart"
          >{{ genre.name
          }}<span
            v-if="rewrittenTags(genre).length"
            class="detail-hero-genres__source text-[12px] text-white/60"
          >
            ({{
              $t("genre_manage.source_inline", {
                tags: rewrittenTags(genre).join(", "),
              })
            }})</span
          ></span
        ><template v-if="index < genres.length - 1">,</template>
      </template>
    </p>
    <!-- the link reads as text, so the button chrome goes -->
    <button
      v-if="isClamped"
      type="button"
      :class="[
        'detail-hero-genres__all max-w-full min-w-0 cursor-pointer truncate border-0 bg-transparent p-0 text-[13px] font-semibold text-inherit',
        LINK_CLASSES,
      ]"
      @click="showAll = true"
    >
      {{ $t("all_genres", { count: genres.length }) }}
    </button>
    <DetailHeroGenresDialog
      v-model:open="showAll"
      :genres="genres"
      :sources="sources"
      :media-type="item.media_type"
      :item-name="item.name"
      @select="handleMediaItemClick"
      @menu="showGenreMenu"
    />
    <UnplugTagDialog
      v-if="unplug"
      :open="true"
      :tag="unplug.tag"
      :genre-id="unplug.genre.item_id"
      :genre-name="unplug.genre.name"
      @update:open="unplug = null"
      @done="load"
    />
    <PromoteAliasDialog
      v-if="makeOwnGenre"
      :model-value="true"
      :alias="makeOwnGenre.tag"
      :genre-item-id="makeOwnGenre.genre.item_id"
      stay
      @update:model-value="makeOwnGenre = null"
      @promoted="load"
    />
  </div>
</template>

<script setup lang="ts">
import DetailHeroGenresDialog from "@/components/details/DetailHeroGenresDialog.vue";
import PromoteAliasDialog from "@/components/genre/PromoteAliasDialog.vue";
import UnplugTagDialog from "@/components/genre/UnplugTagDialog.vue";
import { useGenreChipMenu } from "@/composables/useGenreChipMenu";
import { useHoldToOpenMenu } from "@/composables/useHoldToOpenMenu";
import { useItemGenres } from "@/composables/useItemGenres";
import { aliasTagsOfSource, findGenreSource } from "@/helpers/genre_sources";
import { handleMediaItemClick } from "@/helpers/media_item_actions";
import type { Genre, MediaItemType } from "@/plugins/api/interfaces";
import { useResizeObserver } from "@vueuse/core";
import { nextTick, ref, useTemplateRef, watch } from "vue";

export interface Props {
  item: MediaItemType;
}
const props = defineProps<Props>();

const LINK_CLASSES =
  "hover:underline focus-visible:rounded-[4px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[rgb(var(--v-theme-primary))]";

const { genres, sources, load, sourceText } = useItemGenres(() => props.item);
// a tag the genre was renamed from is what surprises users, so it shows inline;
// a tag with the genre's own name would only repeat it
const rewrittenTags = (genre: Genre) =>
  aliasTagsOfSource(findGenreSource(sources.value, genre), genre);
const { showGenreMenu, unplug, makeOwnGenre } = useGenreChipMenu(
  () => props.item,
  sources,
  load,
);

const list = useTemplateRef<HTMLElement>("list");
const showAll = ref(false);
const isClamped = ref(false);
// the names past the clamp are out of sight, so out of the tab order and the
// screen reader too; the dialog has them all
const visibleCount = ref(Infinity);

const measureClamp = function () {
  const el = list.value;
  // subpixel line heights can round scrollHeight a pixel above clientHeight
  isClamped.value = !!el && el.scrollHeight > el.clientHeight + 1;
  if (!el || !isClamped.value) {
    visibleCount.value = Infinity;
    return;
  }
  const bottom = el.getBoundingClientRect().bottom;
  const names = el.querySelectorAll(".detail-hero-genres__genre");
  const firstHidden = Array.from(names).findIndex(
    (name) => (name.getClientRects()[0]?.top ?? bottom) >= bottom - 1,
  );
  visibleCount.value = firstHidden === -1 ? names.length : firstHidden;
};
useResizeObserver(list, measureClamp);
watch(genres, () => nextTick(measureClamp));

watch(
  () => props.item,
  () => {
    showAll.value = false;
  },
);

const { onHold, onTouchStart, swallowClickAfterHold } = useHoldToOpenMenu<
  [Genre]
>((event, genre) => showGenreMenu(event, genre));

const genreKey = function (event: KeyboardEvent, genre: Genre) {
  const rect = (event.target as HTMLElement).getBoundingClientRect();
  handleMediaItemClick(genre, rect.left, rect.bottom);
};

const genreClick = function (event: MouseEvent, genre: Genre) {
  // the click a long-press leaves behind opened the menu, it is not a tap
  if (swallowClickAfterHold(event)) return;
  handleMediaItemClick(genre, event.clientX, event.clientY);
};
</script>

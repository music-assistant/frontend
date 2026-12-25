<template>
  <div class="relative z-10 min-w-0 space-y-2">
    <h3 v-if="entries.length" :class="LABEL_CLASS">
      {{ $t("genre_manage.patchbay_also") }}
    </h3>
    <ul
      class="m-0 list-none p-0"
      :class="
        vertical ? 'flex flex-wrap items-end gap-x-2 gap-y-4' : 'space-y-2.5'
      "
    >
      <li v-for="entry in entries" :key="entry.genre.genre_id">
        <button
          type="button"
          :data-drop-target="entry.genre.genre_id"
          class="group/entry flex max-w-full items-center text-left transition-opacity outline-none"
          :class="[
            vertical
              ? 'flex-col-reverse gap-1 text-sm'
              : 'w-fit gap-2 text-base',
            isDim(entry) ? 'opacity-30' : '',
          ]"
          :aria-pressed="isSelected(entry)"
          @click="emit('pick', entry)"
        >
          <span
            :data-jack="`genre:${entry.genre.genre_id}`"
            class="shrink-0"
            :class="[
              JACK_CLASS,
              isLit(entry) ? LIT_JACK_CLASS : MUTED_JACK_CLASS,
            ]"
          ></span>
          <span
            :class="[
              PILL_CLASS,
              PILL_DROP_RING_CLASS,
              vertical ? VERTICAL_PILL_CLASS : 'rounded-2xl py-1.5 pr-3.5 pl-2',
              isSelected(entry)
                ? [SELECTED_CLASS, LIT_JACK_CLASS]
                : 'group-hover/entry:bg-accent',
            ]"
          >
            <span
              class="flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[rgba(var(--v-theme-on-surface),0.08)]"
              :style="
                thumbFor(entry)?.custom === false
                  ? { background: bannerBackground }
                  : undefined
              "
            >
              <img
                v-if="thumbFor(entry)"
                :src="thumbFor(entry)?.src"
                alt=""
                loading="lazy"
                :class="
                  thumbFor(entry)?.custom
                    ? 'size-full object-cover'
                    : 'size-5 object-contain brightness-0 invert'
                "
              />
              <GenreIcon v-else class="size-3.5 text-muted-foreground" />
            </span>
            <span
              class="min-w-0 truncate"
              :class="vertical ? ['min-h-0', VERTICAL_TEXT_CLASS] : ''"
            >
              {{ entry.genre.name }}
            </span>
            <span
              class="shrink-0 text-muted-foreground tabular-nums"
              :class="vertical ? ['text-xs', VERTICAL_TEXT_CLASS] : 'text-sm'"
            >
              {{ entry.count.toLocaleString() }}
            </span>
          </span>
        </button>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import {
  bannerBackground,
  itemArtwork,
  usesGenreIconTreatment,
} from "@/components/discover/editorialArtwork";
import GenreIcon from "@/components/icons/GenreIcon.vue";
import {
  JACK_CLASS,
  LIT_JACK_CLASS,
  MUTED_JACK_CLASS,
  VERTICAL_PILL_SIZE_CLASS,
  type FanOutGenre,
} from "@/helpers/genre_patchbay";
import type { Genre } from "@/plugins/api/interfaces";

const THUMB_SIZE = 64;
const LABEL_CLASS =
  "m-0 text-[13px] font-normal text-[rgba(var(--v-theme-on-surface),0.6)]";
// the text reads bottom to top in a narrow pill
const VERTICAL_TEXT_CLASS = "rotate-180 [writing-mode:vertical-rl]";
// reversed, so the thumbnail sits at the bottom end
const VERTICAL_PILL_CLASS = [
  VERTICAL_PILL_SIZE_CLASS,
  "flex-col-reverse justify-start rounded-full pt-3 pb-2",
];
const PILL_CLASS =
  "flex min-w-0 items-center gap-1.5 border transition-colors group-focus-visible/entry:ring-ring/50 group-focus-visible/entry:ring-[3px]";
const SELECTED_CLASS = "bg-[rgba(var(--v-theme-primary),0.12)]";
const PILL_DROP_RING_CLASS =
  "group-data-[dragging=true]/bay:group-hover/entry:ring-2 group-data-[dragging=true]/bay:group-hover/entry:ring-[rgb(var(--v-theme-primary))]";

const props = defineProps<{
  entries: FanOutGenre[];
  // full genres loaded for the first few entries, for their artwork
  genres: Record<number, Genre | undefined>;
  selectedKey: string | null;
  // the genres the selection lights up, null when nothing is selected
  hotKeys: Set<string> | null;
  vertical: boolean;
}>();
const emit = defineEmits<{ pick: [entry: FanOutGenre] }>();

const keyOf = (entry: FanOutGenre) => String(entry.genre.genre_id);
const isSelected = (entry: FanOutGenre) => props.selectedKey === keyOf(entry);
const isDim = (entry: FanOutGenre) =>
  !!props.hotKeys && !props.hotKeys.has(keyOf(entry));
const isLit = (entry: FanOutGenre) =>
  isSelected(entry) || !!props.hotKeys?.has(keyOf(entry));

const thumbFor = function (entry: FanOutGenre) {
  const genre = props.genres[entry.genre.genre_id];
  const image = genre && itemArtwork(genre, THUMB_SIZE).image;
  return genre && image
    ? { src: image, custom: !usesGenreIconTreatment(genre) }
    : null;
};
</script>

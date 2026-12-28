<template>
  <aside
    class="relative z-10 min-w-0 space-y-3 text-sm"
    :aria-label="$t('genre_manage.patchbay_inspector')"
  >
    <h3 :class="LABEL_CLASS">{{ $t("genre_manage.patchbay_inspector") }}</h3>

    <template v-if="mode === 'plug'">
      <p class="m-0">{{ text }}</p>
      <div class="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          :disabled="!canKeepCurrent"
          @click="emit('add')"
        >
          {{ $t("genre_manage.patchbay_plug_add") }}
        </Button>
        <Button size="sm" variant="outline" @click="emit('move')">
          {{ $t("genre_manage.patchbay_plug_move") }}
        </Button>
        <Button size="sm" variant="ghost" @click="emit('cancel')">
          {{ $t("genre_manage.patchbay_cancel") }}
        </Button>
      </div>
    </template>

    <template v-else-if="mode === 'tag' && pickedTag">
      <div class="flex items-center gap-2 text-base font-semibold">
        <span
          class="size-2.5 shrink-0 rounded-full"
          :style="{ background: pickedTagColour }"
        ></span>
        <span class="min-w-0 truncate">{{ pickedTag.tag }}</span>
      </div>
      <ul class="m-0 list-none space-y-0.5 p-0">
        <li
          v-for="row in countRows"
          :key="row.key"
          :class="row.value ? '' : 'text-muted-foreground'"
        >
          {{ $t(row.label, { count: row.value }, row.value) }}
        </li>
      </ul>
      <p v-if="excludedCounts" class="m-0 text-[13px] text-muted-foreground">
        {{ $t("genre_manage.patchbay_excluded", { counts: excludedCounts }) }}
      </p>
      <div class="space-y-1 pt-3">
        <h4 :class="SECTION_CLASS">{{ $t("genre_manage.patchbay_feeds") }}</h4>
        <ul class="m-0 list-none space-y-0.5 p-0">
          <li
            v-for="genre in pickedTag.genres"
            :key="genre.genre_id"
            data-row
            class="flex items-center justify-between gap-2"
          >
            <span v-if="genre.genre_id === genreId" class="min-w-0 truncate">
              {{ genre.name }}
            </span>
            <button
              v-else
              type="button"
              class="min-w-0 truncate text-left underline-offset-2 hover:underline"
              @click="emit('openGenre', String(genre.genre_id))"
            >
              {{ genre.name }}
            </button>
            <span class="shrink-0 text-xs text-muted-foreground">
              {{ $t(`genre_manage.patchbay_via_${genre.via}`) }}
            </span>
          </li>
        </ul>
      </div>
      <Button
        v-if="canUnplug"
        size="sm"
        variant="outline"
        @click="emit('unplug')"
      >
        {{ $t("genre_manage.patchbay_unplug") }}
      </Button>
    </template>

    <template v-else-if="mode === 'genre' && pickedGenre">
      <div class="text-base font-semibold">{{ pickedGenre.genre.name }}</div>
      <div class="space-y-1 pt-3">
        <h4 :class="SECTION_CLASS">{{ $t("genre_manage.patchbay_fed_by") }}</h4>
        <ul class="m-0 list-none space-y-0.5 p-0">
          <li
            v-for="feeder in feeders"
            :key="feeder.tag"
            data-row
            class="flex items-center justify-between gap-2"
          >
            <button
              type="button"
              class="min-w-0 truncate text-left underline-offset-2 hover:underline"
              @click="emit('selectTag', feeder.tag)"
            >
              {{ feeder.tag }}
            </button>
            <span class="shrink-0 text-xs text-muted-foreground">
              {{ feeder.count.toLocaleString() }}
            </span>
          </li>
        </ul>
      </div>
      <Button size="sm" variant="outline" @click="emit('open')">
        {{ $t("genre_manage.patchbay_open_genre") }}
      </Button>
    </template>

    <template v-else>
      <dl class="m-0 grid grid-cols-2 gap-x-4 gap-y-4">
        <div v-for="stat in stats" :key="stat.key">
          <dt class="m-0 text-2xl font-semibold tabular-nums">
            {{ stat.value.toLocaleString() }}
          </dt>
          <dd class="m-0 text-[13px] text-muted-foreground">
            {{
              $t(
                `genre_manage.patchbay_inspector_${stat.key}`,
                { count: stat.value },
                stat.value,
              )
            }}
          </dd>
        </div>
      </dl>
      <p class="m-0 mt-4 text-[13px] text-muted-foreground">
        {{ $t("genre_manage.patchbay_inspector_hint") }}
      </p>
    </template>
  </aside>
</template>

<script setup lang="ts">
import { Button } from "@/components/ui/button";
import type { PatchBaySelection } from "@/composables/usePatchBayCables";
import {
  bayOverview,
  tagColour,
  type FanOutGenre,
} from "@/helpers/genre_patchbay";
import { COUNT_LABEL_KEYS, formatMediaCounts } from "@/helpers/genre_sources";
import type { GenreTag, GenreTagMediaCounts } from "@/plugins/api/interfaces";
import { computed } from "vue";

const LABEL_CLASS =
  "m-0 text-[13px] font-normal text-[rgba(var(--v-theme-on-surface),0.6)]";
// a heading over a list, set apart from the muted count rows above it
const SECTION_CLASS = "m-0 text-[13px] font-semibold text-foreground";

const props = defineProps<{
  mode: "idle" | "plug" | "tag" | "genre";
  // the bar sentence of a pending plug candidate
  text: string;
  canKeepCurrent: boolean;
  // false for a source genre matching by name
  canUnplug: boolean;
  genreId: number;
  genreName: string;
  tags: GenreTag[];
  // the source genres with a pill, their order gives the colours
  visibleTags: GenreTag[];
  fanOut: FanOutGenre[];
  unusedCount: number;
  selection: PatchBaySelection | null;
}>();
const emit = defineEmits<{
  add: [];
  move: [];
  cancel: [];
  unplug: [];
  open: [];
  openGenre: [id: string];
  selectTag: [tag: string];
}>();

const overview = computed(() =>
  bayOverview(props.tags, props.genreId, props.genreName),
);
const stats = computed(() => [
  { key: "shown", value: overview.value.shown },
  { key: "by_alias", value: overview.value.byAlias },
  { key: "fed", value: props.fanOut.length },
  { key: "unused", value: props.unusedCount },
]);

const pickedTag = computed(() =>
  props.tags.find((tag) => tag.tag === props.selection?.id),
);
const pickedTagColour = computed(() =>
  tagColour(
    props.visibleTags.findIndex((tag) => tag.tag === props.selection?.id),
  ),
);
const excludedCounts = computed(() =>
  pickedTag.value ? formatMediaCounts(pickedTag.value.excluded) : "",
);
const countRows = computed(() =>
  (Object.keys(COUNT_LABEL_KEYS) as (keyof GenreTagMediaCounts)[]).map(
    (key) => ({
      key,
      label: COUNT_LABEL_KEYS[key],
      value: pickedTag.value?.counts[key] ?? 0,
    }),
  ),
);

const pickedGenre = computed(() =>
  props.fanOut.find(
    (row) => String(row.genre.genre_id) === props.selection?.id,
  ),
);
const feeders = computed(() =>
  props.tags.filter((tag) => pickedGenre.value?.tagNames.includes(tag.tag)),
);
</script>

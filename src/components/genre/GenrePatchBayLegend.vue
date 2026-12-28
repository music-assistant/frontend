<template>
  <div
    v-if="entries.length || inheritedCounts"
    class="space-y-3 text-[13px] text-[rgba(var(--v-theme-on-surface),0.6)]"
  >
    <p v-if="inheritedCounts" class="m-0">
      {{ $t("genre_manage.patchbay_inherited", { counts: inheritedCounts }) }}
    </p>
    <dl
      v-if="entries.length"
      class="m-0 grid"
      :class="
        vertical
          ? 'gap-x-6 gap-y-4'
          : 'grid-cols-[auto_1fr] items-baseline gap-x-2 gap-y-2 sm:grid-cols-[auto_1fr_auto_1fr] sm:gap-x-3'
      "
    >
      <!-- stacked on a phone so every sample and its text start on one edge;
           on desktop the display: contents wrappers let samples and text form table columns -->
      <div
        v-for="entry in entries"
        :key="entry.term"
        :class="vertical ? 'flex flex-col items-start gap-1' : 'contents'"
      >
        <dt class="m-0 shrink-0 justify-self-start">
          <span
            class="inline-flex h-5 items-center gap-1.5 rounded-full border px-2 text-xs text-foreground"
            :class="SAMPLE_CLASSES[entry.term]"
          >
            <svg
              v-if="entry.term === 'removed'"
              class="h-1 w-5 overflow-visible"
              aria-hidden="true"
            >
              <line
                x1="0"
                y1="50%"
                x2="100%"
                y2="50%"
                stroke="currentColor"
                stroke-width="2.5"
                stroke-linecap="round"
                :stroke-dasharray="REMOVED_CABLE_DASH"
              />
            </svg>
            {{ entry.sample }}
          </span>
        </dt>
        <dd class="m-0 min-w-0">
          <strong class="font-semibold text-foreground">
            {{ $t(`genre_manage.patchbay_legend_${entry.term}`) }}
          </strong>
          {{ $t(`genre_manage.patchbay_legend_${entry.term}_hint`) }}
        </dd>
      </div>
    </dl>
  </div>
</template>

<script setup lang="ts">
import {
  isAliasTag,
  isRemovedTag,
  REMOVED_CABLE_DASH,
} from "@/helpers/genre_patchbay";
import { formatMediaCounts } from "@/helpers/genre_sources";
import type { GenreTag, GenreTagMediaCounts } from "@/plugins/api/interfaces";
import { computed } from "vue";

interface Props {
  genreId: string;
  genreName: string;
  tags: GenreTag[];
  unusedAliases: string[];
  inherited: GenreTagMediaCounts;
  // the rotated bay lists one entry per line
  vertical: boolean;
}
const props = defineProps<Props>();

type Term = "same" | "renamed" | "fan_out" | "removed" | "unused";

const SAMPLE_CLASSES: Partial<Record<Term, string>> = {
  removed: "border-dashed opacity-50",
  unused: "border-dashed opacity-60",
};

const inheritedCounts = computed(() => formatMediaCounts(props.inherited));

// each term is explained with an example from this genre, and only when the
// bay shows one
const entries = computed(() => {
  const { genreId, genreName, tags, unusedAliases } = props;
  const id = Number(genreId);
  const same = tags.find((tag) => !isAliasTag(tag, id, genreName));
  const renamed = tags.find((tag) => isAliasTag(tag, id, genreName));
  const fanOut = tags.find((tag) => tag.genres.length > 1);
  const otherGenre = fanOut?.genres.find(
    (genre) => String(genre.genre_id) !== genreId,
  );
  const removed = tags.find(isRemovedTag);
  const samples: [Term, string | undefined][] = [
    ["same", same?.tag],
    ["renamed", renamed && `${renamed.tag} → ${genreName}`],
    ["fan_out", fanOut && otherGenre && `${fanOut.tag} + ${otherGenre.name}`],
    ["removed", removed?.tag],
    ["unused", unusedAliases[0]],
  ];
  return samples
    .filter((sample): sample is [Term, string] => !!sample[1])
    .map(([term, sample]) => ({ term, sample }));
});
</script>

<template>
  <ul
    class="m-0 list-none p-0"
    :class="
      vertical ? 'flex flex-wrap items-start gap-x-2 gap-y-4' : 'space-y-2.5'
    "
  >
    <li v-for="(tag, row) in visible" :key="tag.tag">
      <GenrePatchBayTag
        :tag="tag"
        :colour="tagColour(row)"
        :selected="selectedTag === tag.tag"
        :lit="hovered === tag.tag || !!hotTags?.has(tag.tag)"
        :dim="!!hotTags && !hotTags.has(tag.tag) && hovered !== tag.tag"
        :tooltip="tagSummary(tag)"
        :renamed-to="renamedTo(tag)"
        :vertical="vertical"
        @click="emit('click', tag.tag)"
        @press="emit('press', $event, tag.tag)"
        @pointerenter="emit('hover', tag.tag)"
        @pointerleave="emit('hover', null)"
      />
    </li>
    <li v-if="hiddenCount">
      <GenrePatchBayOverflow
        :hidden-count="hiddenCount"
        :tags="tags"
        :total="total"
        :has-more="hasMore"
        :genre-id="genreId"
        :genre-name="genreName"
        :vertical="vertical"
        @pick="emit('pick', $event)"
        @show-more="emit('showMore')"
        @open-list="emit('openList')"
      />
    </li>
  </ul>
</template>

<script setup lang="ts">
import GenrePatchBayOverflow from "@/components/genre/GenrePatchBayOverflow.vue";
import GenrePatchBayTag from "@/components/genre/GenrePatchBayTag.vue";
import { isAliasTag, tagColour } from "@/helpers/genre_patchbay";
import type { GenreTag } from "@/plugins/api/interfaces";

const props = defineProps<{
  // every source genre at hand, for the overflow list
  tags: GenreTag[];
  // the ones with a pill of their own
  visible: GenreTag[];
  hiddenCount: number;
  total: number;
  hasMore: boolean;
  genreId: number;
  genreName: string;
  selectedTag: string | null;
  // the source genres the selection lights up, null when nothing is selected
  hotTags: Set<string> | null;
  hovered: string | null;
  tagSummary: (tag: GenreTag) => string;
  vertical: boolean;
}>();
const emit = defineEmits<{
  click: [tag: string];
  press: [event: PointerEvent, tag: string];
  hover: [tag: string | null];
  pick: [tag: GenreTag];
  showMore: [];
  openList: [];
}>();

const renamedTo = (tag: GenreTag) =>
  isAliasTag(tag, props.genreId, props.genreName) ? props.genreName : null;
</script>

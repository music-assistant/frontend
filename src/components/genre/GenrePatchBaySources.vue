<template>
  <ul
    class="m-0 list-none p-0"
    :class="
      vertical ? 'flex flex-wrap items-start gap-x-2 gap-y-4' : 'space-y-2.5'
    "
  >
    <li v-for="tag in visible" :key="tag.tag">
      <GenrePatchBayTag
        :tag="tag"
        :colour="colourOf(tag)"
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
        :genre-id="genreId"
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
  // every loaded source genre, the colours follow its order
  tags: GenreTag[];
  // the ones with a pill of their own
  visible: GenreTag[];
  hiddenCount: number;
  total: number;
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
  pick: [tag: string];
  showMore: [];
  openList: [];
}>();

const colourOf = (tag: GenreTag) => tagColour(props.tags.indexOf(tag));
const renamedTo = (tag: GenreTag) =>
  isAliasTag(tag, props.genreId, props.genreName) ? props.genreName : null;
</script>

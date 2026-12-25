<template>
  <!-- the tile needs its full width to keep the name clear of the icon -->
  <div class="relative z-10" :class="vertical ? 'self-stretch' : 'self-center'">
    <div
      data-drop-target="center"
      class="relative rounded-2xl"
      :class="DROP_RING_CLASS"
    >
      <EditorialGenreTile
        :item="genre"
        class="pointer-events-none w-full"
        tabindex="-1"
      />
      <span
        data-jack="in"
        :class="[
          NODE_JACK_CLASS,
          vertical
            ? '-bottom-2 left-1/2 -translate-x-1/2'
            : 'top-1/2 -left-2 -translate-y-1/2',
        ]"
      ></span>
    </div>
  </div>
</template>

<script setup lang="ts">
import EditorialGenreTile from "@/components/discover/EditorialGenreTile.vue";
import { JACK_CLASS, LIT_JACK_CLASS } from "@/helpers/genre_patchbay";
import type { Genre } from "@/plugins/api/interfaces";

const NODE_JACK_CLASS = `absolute z-10 ${JACK_CLASS} ${LIT_JACK_CLASS}`;
// a faint ring while a cable is being pulled, a full one under the pointer
const DROP_RING_CLASS =
  "group-data-[dragging=true]/bay:ring-2 group-data-[dragging=true]/bay:ring-[rgba(var(--v-theme-primary),0.4)] group-data-[dragging=true]/bay:hover:ring-[rgb(var(--v-theme-primary))]";

defineProps<{
  genre: Genre;
  // the rotated bay puts the jack on the bottom edge
  vertical: boolean;
}>();
</script>

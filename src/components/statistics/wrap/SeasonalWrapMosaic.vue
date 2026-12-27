<template>
  <div
    class="relative overflow-hidden rounded-lg bg-muted text-muted-foreground"
    aria-hidden="true"
  >
    <div
      v-if="artwork.length >= MOSAIC_TILES"
      class="grid size-full grid-cols-2"
    >
      <img
        v-for="url in artwork.slice(0, MOSAIC_TILES)"
        :key="url"
        :src="url"
        alt=""
        draggable="false"
        class="size-full object-cover"
      />
    </div>
    <img
      v-else-if="artwork.length"
      :src="artwork[0]"
      alt=""
      draggable="false"
      class="size-full object-cover"
    />
    <Disc3
      v-else
      class="absolute inset-0 m-auto size-12 max-h-[50%] max-w-[50%]"
    />
  </div>
</template>

<script setup lang="ts">
import { useSeasonalWrap } from "@/composables/useSeasonalWrap";
import { Disc3 } from "@lucide/vue";

// the covers of the wrap's top tracks: four as a grid, fewer as the first alone
const MOSAIC_TILES = 4;

const { artwork } = useSeasonalWrap();
</script>

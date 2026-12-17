<template>
  <div
    class="relative shrink-0 overflow-hidden bg-muted text-muted-foreground"
    :class="isArtist ? 'rounded-full' : 'rounded-lg'"
  >
    <img
      v-if="url && !failed"
      :src="url"
      alt=""
      draggable="false"
      class="size-full object-cover"
      aria-hidden="true"
      @error="failed = true"
    />
    <component
      :is="isArtist ? User : Disc3"
      v-else
      class="absolute inset-0 m-auto size-[45%] max-h-12 max-w-12"
      aria-hidden="true"
      data-testid="seasonal-wrap-artwork-placeholder"
    />
    <slot />
  </div>
</template>

<script setup lang="ts">
import { wrapArtworkUrl } from "@/composables/useSeasonalWrap";
import { MediaType, type ItemMapping } from "@/plugins/api/interfaces";
import { Disc3, User } from "@lucide/vue";
import { computed, ref, watch } from "vue";

// an artist's picture is round, any other artwork square; the slot sits on top of it
const props = defineProps<{
  item: ItemMapping;
}>();

const url = computed(() => wrapArtworkUrl(props.item));
// an image that fails to load shows the placeholder until the url changes
const failed = ref(false);
watch(url, () => (failed.value = false));
const isArtist = computed(() => props.item.media_type === MediaType.ARTIST);
</script>

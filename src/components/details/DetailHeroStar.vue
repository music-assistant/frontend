<template>
  <!-- beside the favorite on the artwork, with the same backdrop chrome;
       live cross-tab updates arrive as FAVORITE_UPDATED (rating rides along) -->
  <div
    v-if="ratable"
    class="mr-2 inline-flex items-center rounded-lg bg-black/35 px-2 py-1.5 hover:bg-black/45"
  >
    <StarRating :item="item" />
  </div>
</template>

<script setup lang="ts">
import StarRating from "@/components/StarRating.vue";
import { setRatingState, subscribeOwnFavorites } from "@/helpers/favorites";
import { canRateItem, type RatableItem } from "@/helpers/rating";
import { computed, onMounted, onUnmounted } from "vue";

export interface Props {
  item: RatableItem;
}

const props = defineProps<Props>();

const ratable = computed(() => canRateItem(props.item));

let unsubscribeFavorites: (() => void) | undefined;
onMounted(() => {
  unsubscribeFavorites = subscribeOwnFavorites((update) => {
    if (props.item?.uri === update.uri && "rating" in update) {
      setRatingState(props.item, update.rating ?? null);
    }
  });
});
onUnmounted(() => unsubscribeFavorites?.());
</script>

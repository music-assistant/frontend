<template>
  <div
    class="inline-flex items-center gap-0.5"
    role="radiogroup"
    :aria-label="$t('rating')"
    @mouseleave="hover = null"
  >
    <button
      v-for="index in 5"
      :key="index"
      type="button"
      role="radio"
      :aria-checked="displayed === index"
      :aria-label="$t('rating_stars', index - 1)"
      :title="starRatingLabel((index - 1) as unknown as number)"
      class="relative rounded p-0.5 text-amber-400 transition-opacity hover:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      :class="interactive ? 'opacity-80' : 'pointer-events-none opacity-90'"
      @click.stop="onStarClick(index - 1, $event)"
      @mouseenter="hover = index - 1"
      @keydown.enter.prevent="onStarClick(index - 1, $event)"
      @keydown.space.prevent="onStarClick(index - 1, $event)"
    >
      <Star
        class="size-4"
        :fill="fill(index - 1) === 'empty' ? 'none' : 'currentColor'"
        :stroke-width="fill(index - 1) === 'empty' ? 2 : 0"
      />
      <span
        v-if="fill(index - 1) === 'half'"
        class="absolute inset-y-0 left-0 w-1/2 overflow-hidden"
        aria-hidden="true"
      >
        <Star
          class="size-4 translate-x-0.5"
          fill="currentColor"
          :stroke-width="0"
        />
      </span>
      <span class="sr-only">{{ starRatingLabel(displayed) }}</span>
    </button>
    <button
      v-if="interactive && value != null"
      type="button"
      class="ml-1 rounded p-0.5 text-muted-foreground opacity-70 hover:opacity-100"
      :aria-label="$t('rating_clear')"
      :title="$t('rating_clear')"
      @click.stop="clear"
    >
      <X class="size-3.5" />
    </button>
  </div>
</template>

<script setup lang="ts">
import {
  effectiveRating,
  starFill,
  starRatingLabel,
  setRating,
  type RatableItem,
} from "@/helpers/rating";
import { Star, X } from "@lucide/vue";
import { computed, ref } from "vue";

export interface Props {
  /** The item whose rating is shown (and, when editable, changed). */
  item: RatableItem;
  /** Read-only stars (display), e.g. in a table cell. */
  readonly?: boolean;
}

const props = withDefaults(defineProps<Props>(), { readonly: false });

const hover = ref<number | null>(null);

const value = computed(() => effectiveRating(props.item));
const interactive = computed(() => !props.readonly);
const displayed = computed(() => hover.value ?? value.value ?? 0);

const fill = (index: number) => starFill(index, displayed.value);

const onStarClick = async (
  index: number,
  event: MouseEvent | KeyboardEvent,
) => {
  if (!interactive.value) return;
  // clicking the left half of a star gives a half star (keyboard: whole)
  let rating = index + 1;
  if (event instanceof MouseEvent) {
    const target = event.currentTarget as HTMLElement;
    const rect = target.getBoundingClientRect();
    if (event.clientX - rect.left < rect.width / 2) rating = index + 0.5;
  }
  // clicking the current rating again clears it
  if (rating === value.value) rating = 0;
  await setRating(props.item, rating === 0 ? null : rating);
};

const clear = async () => {
  await setRating(props.item, null);
};
</script>

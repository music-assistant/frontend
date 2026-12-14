<template>
  <div
    v-if="source"
    ref="offer"
    :class="
      cn(
        // positioned and opaque, so the artwork tint of the player bar stays
        // behind it; the bar's own surface, a shade lighter or darker
        'text-muted-foreground relative flex h-7 w-full shrink-0 items-center gap-2.5 border-b bg-[color-mix(in_srgb,var(--foreground)_5%,rgb(var(--v-theme-overlay)))] pr-2.5 pl-[15px] text-xs',
        floating && 'pl-3',
      )
    "
  >
    <i18n-t :keypath="textKey" tag="p" scope="global" class="min-w-0 truncate">
      <template #player>{{ sourceName }}</template>
      <template #title>
        <span class="text-foreground font-medium">{{ title }}</span>
      </template>
      <template #artist>{{ artist }}</template>
    </i18n-t>
    <template v-if="canJoin">
      <Button variant="link" :class="ACTION_CLASS" @click="join">
        {{ $t("move_or_join.join") }}
      </Button>
      <span class="bg-muted-foreground/45 h-3 w-px shrink-0"></span>
    </template>
    <Button variant="link" :class="ACTION_CLASS" @click="moveHere">
      {{ $t("move_or_join.move_here") }}
    </Button>
    <Button
      variant="ghost"
      size="icon-xs"
      class="ml-auto"
      :aria-label="$t('move_or_join.hide')"
      @click="hide"
    >
      <X class="size-3.5" />
    </Button>
  </div>
</template>

<script setup lang="ts">
import { Button } from "@/components/ui/button";
import { useMoveOrJoinOffer } from "@/composables/useMoveOrJoinOffer";
import { getPlayerName } from "@/helpers/players";
import { cn } from "@/lib/utils";
import { X } from "@lucide/vue";
import { useElementSize } from "@vueuse/core";
import { computed, onBeforeUnmount, useTemplateRef, watchEffect } from "vue";

const props = withDefaults(
  defineProps<{
    /** the row inside the floating mobile player, which leaves out the track */
    floating?: boolean;
  }>(),
  {
    floating: false,
  },
);

const ACTION_CLASS = "h-auto shrink-0 p-0 text-xs";
const OFFER_HEIGHT_PROPERTY = "--player-bar-offer-height";

const { source, canJoin, join, moveHere, hide } = useMoveOrJoinOffer();

const offer = useTemplateRef<HTMLElement>("offer");
const { height: offerHeight } = useElementSize(offer, undefined, {
  box: "border-box",
});

const sourceName = computed(() =>
  source.value ? getPlayerName(source.value, Infinity) : "",
);
const title = computed(() =>
  props.floating ? undefined : source.value?.current_media?.title,
);
const artist = computed(() => source.value?.current_media?.artist);

const textKey = computed(() => {
  if (!title.value) return "move_or_join.is_playing";
  return artist.value
    ? "move_or_join.is_playing_title_artist"
    : "move_or_join.is_playing_title";
});

// the desktop bar grows by this row, which everything that floats clear of the
// bars reads from here; the floating player is measured as a whole instead
watchEffect(() => {
  if (props.floating) return;
  document.documentElement.style.setProperty(
    OFFER_HEIGHT_PROPERTY,
    `${Math.ceil(offerHeight.value)}px`,
  );
});

onBeforeUnmount(() => {
  if (!props.floating) {
    document.documentElement.style.removeProperty(OFFER_HEIGHT_PROPERTY);
  }
});
</script>

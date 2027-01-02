<template>
  <div
    v-hold="onHold"
    class="relative"
    @contextmenu.prevent="emit('menu', $event)"
    @click.capture="swallowClickAfterHold"
    @touchstart.passive="onTouchStart"
  >
    <CommandItem
      ref="option"
      :value="value"
      :class="['group gap-3 py-2', showPlay ? 'pr-18.5' : 'pr-11.5']"
      @select="emit('select')"
    >
      <slot />
    </CommandItem>
    <!-- beside the option, as Safari hides what is inside one from screen readers;
         the after: layers catch taps that just miss, which would open the item -->
    <button
      v-if="showPlay"
      type="button"
      tabindex="-1"
      class="command-center-play-mobile absolute inset-y-0 right-11.5 my-auto inline-flex size-4.5 items-center justify-center rounded-full bg-primary text-white after:absolute after:-inset-1.25"
      :aria-label="`${$t('play')}: ${name}`"
      @pointermove="passToOption"
      @click="emit('play', $event)"
    >
      <Play
        class="play-icon-centered size-2.5"
        fill="currentColor"
        :stroke-width="0"
      />
    </button>
    <button
      type="button"
      tabindex="-1"
      class="absolute inset-y-0 right-2 my-auto inline-flex size-7 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground pointer-coarse:after:absolute pointer-coarse:after:-inset-1.25"
      :aria-label="`${$t('more_options')}: ${name}`"
      @mousedown.prevent
      @pointermove="passToOption"
      @click="emit('menu', $event)"
    >
      <EllipsisVertical :size="16" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { CommandItem } from "@/components/ui/command";
import { useHoldToOpenMenu } from "@/composables/useHoldToOpenMenu";
import { $t } from "@/plugins/i18n";
import { EllipsisVertical, Play } from "@lucide/vue";
import { useTemplateRef } from "vue";

defineProps<{
  value: string;
  name: string;
  showPlay?: boolean;
}>();

const emit = defineEmits<{
  select: [];
  play: [event: MouseEvent];
  menu: [event: Event];
}>();

const option = useTemplateRef("option");

const { onHold, onTouchStart, swallowClickAfterHold } = useHoldToOpenMenu(
  (event) => emit("menu", event),
);

// the highlight only follows a pointer that moves over an option
function passToOption(event: PointerEvent) {
  option.value?.$el.dispatchEvent(new PointerEvent(event.type, event));
}
</script>

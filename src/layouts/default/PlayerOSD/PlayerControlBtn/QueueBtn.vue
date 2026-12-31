<template>
  <Button
    :variant="variant"
    size="icon-lg"
    :aria-label="$t('tooltip.toggle_queue')"
    v-bind="$attrs"
    :title="$t('tooltip.toggle_queue')"
    :data-active="active"
    :aria-expanded="active ? 'true' : 'false'"
    :disabled="disabled"
    :class="{ 'text-primary': active }"
    @click="togglePlayerQueue"
  >
    <ListVideo
      class="size-(--icon-size)"
      :style="{ '--icon-size': `${size}px` }"
    />
  </Button>
</template>

<script setup lang="ts">
defineOptions({ inheritAttrs: false });
import { Button, type ButtonVariants } from "@/components/ui/button";
import {
  isPlayerQueueControlDisabled,
  togglePlayerQueue,
} from "@/helpers/player_queue";
import { store } from "@/plugins/store";
import { ListVideo } from "@lucide/vue";
import { computed } from "vue";

export interface Props {
  size?: number;
  /** look of the button */
  variant?: ButtonVariants["variant"];
}

withDefaults(defineProps<Props>(), {
  size: 20,
  variant: "ghost",
});

const active = computed(
  () => store.showFullscreenPlayer && store.showQueueItems,
);
const disabled = computed(isPlayerQueueControlDisabled);
</script>

<template>
  <TooltipProvider :delay-duration="200">
    <Tooltip v-model:open="open">
      <TooltipTrigger as-child>
        <Button
          variant="ghost"
          size="icon-sm"
          :aria-label="$t('move_or_join.move_playback_here')"
          @click.stop="emit('click')"
        >
          <ArrowRightToLine class="size-5" />
        </Button>
      </TooltipTrigger>
      <!-- the player list it sits in is a popout above the app -->
      <TooltipContent class="z-[10001]">
        {{ $t("move_or_join.move_playback_here") }}
      </TooltipContent>
    </Tooltip>
  </TooltipProvider>
</template>

<script setup lang="ts">
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ArrowRightToLine } from "@lucide/vue";
import { ref, watch } from "vue";

const props = defineProps<{
  /** show the tooltip by itself, to point the button out */
  hint?: boolean;
}>();
const emit = defineEmits<{
  (event: "click"): void;
}>();

const open = ref(false);

watch(
  () => props.hint,
  (hint) => {
    open.value = hint === true;
  },
  { immediate: true },
);
</script>

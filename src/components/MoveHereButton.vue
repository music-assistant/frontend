<template>
  <TooltipProvider :delay-duration="200">
    <Tooltip v-model:open="open">
      <TooltipTrigger as-child>
        <Button
          variant="ghost"
          size="icon-sm"
          :aria-label="label"
          @click.stop="emit('click')"
        >
          <ArrowRightToLine class="size-5" />
        </Button>
      </TooltipTrigger>
      <!-- the player list it sits in is a popout above the app -->
      <TooltipContent class="z-[10001]">{{ label }}</TooltipContent>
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
  /** what the button moves where, as its tooltip and accessible name */
  label: string;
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

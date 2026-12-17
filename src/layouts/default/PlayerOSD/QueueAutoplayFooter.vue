<!--
  What happens once the queue runs out; queued Autoplay items say that with
  their own section instead, and an endless mix keeps filling itself.
-->
<template>
  <div
    v-if="visible"
    class="mx-2 mt-3 border-x-0 border-t border-b-0 border-dashed border-overlay-muted-border pt-2.5 text-[0.8rem] text-overlay-foreground/65"
  >
    {{ text }}
  </div>
</template>

<script setup lang="ts">
import { useQueueModes } from "@/layouts/default/PlayerOSD/useQueueModes";
import { $t } from "@/plugins/i18n";
import { computed } from "vue";

const props = defineProps<{
  // whether the queue holds upcoming items Autoplay added
  hasAutoplayItems: boolean;
}>();

const {
  queue,
  dynamicModeActive,
  autoplayApplicable,
  autoplayEnabled,
  repeatLocked,
} = useQueueModes();

const visible = computed(() => {
  if (dynamicModeActive.value) return queue.value?.active === true;
  return (
    autoplayApplicable.value &&
    (repeatLocked.value || !autoplayEnabled.value || !props.hasAutoplayItems)
  );
});

const text = computed(() => {
  if (dynamicModeActive.value) return $t("endless_mix_queue_end");
  if (repeatLocked.value) return $t("autoplay_repeat_disabled");
  return autoplayEnabled.value
    ? $t("autoplay_on_queue_end")
    : $t("autoplay_off_queue_end");
});
</script>

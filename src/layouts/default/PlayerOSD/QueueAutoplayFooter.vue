<!--
  What happens once the queue runs out; queued Autoplay items say that with
  their own section instead.
-->
<template>
  <div
    v-if="visible"
    class="mx-2 mt-3 flex items-center justify-between gap-3 border-x-0 border-t border-b-0 border-dashed border-overlay-muted-border pt-2.5 text-[0.8rem] text-overlay-foreground/65"
  >
    <span>{{ text }}</span>
    <UnavailableControlButton
      v-if="repeatLocked"
      :aria-label="$t('autoplay')"
      aria-checked="false"
      aria-disabled="true"
      role="switch"
      class="shrink-0 cursor-help opacity-50"
      :description="$t('autoplay_repeat_disabled')"
    >
      <Switch
        as="span"
        :model-value="false"
        disabled
        aria-hidden="true"
        tabindex="-1"
        class="pointer-events-none"
      />
    </UnavailableControlButton>
    <Switch
      v-else
      :model-value="autoplayEnabled"
      class="shrink-0"
      :aria-label="
        autoplayEnabled ? $t('autoplay_disable') : $t('autoplay_enable')
      "
      @update:model-value="setAutoplay"
    />
  </div>
</template>

<script setup lang="ts">
import { Switch } from "@/components/ui/switch";
import UnavailableControlButton from "@/layouts/default/PlayerOSD/UnavailableControlButton.vue";
import { useQueueModes } from "@/layouts/default/PlayerOSD/useQueueModes";
import { $t } from "@/plugins/i18n";
import { computed } from "vue";

const props = defineProps<{
  // whether the queue holds upcoming items Autoplay added
  hasAutoplayItems: boolean;
}>();

const { autoplayApplicable, autoplayEnabled, repeatLocked, setAutoplay } =
  useQueueModes();

const visible = computed(
  () =>
    autoplayApplicable.value &&
    (repeatLocked.value || !autoplayEnabled.value || !props.hasAutoplayItems),
);

const text = computed(() => {
  if (repeatLocked.value) return $t("autoplay_repeat_disabled");
  return autoplayEnabled.value
    ? $t("autoplay_on_queue_end")
    : $t("autoplay_off_queue_end");
});
</script>

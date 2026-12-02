<template>
  <div class="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
    <Switch
      :id="switchId"
      v-model="showAdvancedSettings"
      :data-testid="testId"
    />
    <Label :for="switchId" class="cursor-pointer">
      {{ $t("settings.show_advanced_settings") }}
    </Label>
    <!-- the key to the line that marks an advanced setting in the form; a
         screen reader hears the word with each of them instead -->
    <span
      v-if="showAdvancedSettings"
      class="flex items-center gap-1.5 text-xs text-muted-foreground max-sm:ms-auto sm:ps-2"
      data-testid="advanced-legend"
      aria-hidden="true"
    >
      <span class="h-3.5 w-0.5 rounded-full bg-primary/50"></span>
      {{ $t("settings.advanced") }}
    </span>
  </div>
</template>

<script setup lang="ts">
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useId } from "vue";

/**
 * Reveals the advanced entries of a settings form, sized to sit at the end of the
 * header row of a settings screen.
 */
defineProps<{
  /** Names the toggle of this settings screen, so tests can address it. */
  testId: string;
}>();

const showAdvancedSettings = defineModel<boolean>("showAdvancedSettings", {
  default: false,
});

const switchId = useId();
</script>

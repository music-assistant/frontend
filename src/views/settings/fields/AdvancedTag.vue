<template>
  <!-- flows with the text of the label; the negative margin keeps the line of
       the label as high as it is without the tag -->
  <Badge
    v-if="always || inLabel"
    variant="outline"
    class="-my-0.5 ms-1 h-[18px] rounded-md px-1.5 text-[11px] leading-none font-normal text-muted-foreground"
    data-testid="config-entry-advanced"
  >
    {{ $t("settings.advanced") }}
  </Badge>
</template>

<script setup lang="ts">
import { Badge } from "@/components/ui/badge";
import { useAdvancedLabel } from "@/composables/useAdvancedLabel";
import { $t } from "@/plugins/i18n";

/**
 * The tag marking an advanced setting, shown after the label of its field.
 */
defineProps<{
  // shown whatever the row says, for a field without a label to follow
  always?: boolean;
}>();

const inLabel = useAdvancedLabel();
</script>

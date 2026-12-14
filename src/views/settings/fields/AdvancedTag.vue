<template>
  <Badge
    v-if="always || inLabel"
    variant="outline"
    class="h-[18px] rounded-md px-1.5 text-[11px] leading-none font-normal text-muted-foreground"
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
 * The tag marking an advanced setting, shown beside the label of its field and
 * centred on however many lines that label takes.
 */
defineProps<{
  // shown whatever the row says, for a field without a label to follow
  always?: boolean;
}>();

const inLabel = useAdvancedLabel();
</script>

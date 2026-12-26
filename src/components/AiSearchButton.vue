<template>
  <Button
    variant="ghost"
    :size="iconOnly ? 'icon-sm' : 'sm'"
    :loading="loading"
    :aria-label="iconOnly ? tooltip : undefined"
    :title="tooltip"
    @mousedown.prevent
  >
    <Sparkles v-if="!loading" aria-hidden="true" />
    <template v-if="!iconOnly">{{ $t("ai_search_button") }}</template>
  </Button>
</template>

<script setup lang="ts">
import { Button } from "@/components/ui/button";
import { $t } from "@/plugins/i18n";
import { Sparkles } from "@lucide/vue";
import { computed } from "vue";

const props = defineProps<{
  // the AI service the typed text is sent to
  engineName?: string;
  loading: boolean;
  iconOnly?: boolean;
}>();

const tooltip = computed(() =>
  $t("ai_search_button_tooltip", [props.engineName]),
);
</script>

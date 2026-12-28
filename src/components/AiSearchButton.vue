<template>
  <Button
    variant="ghost"
    size="sm"
    :loading="loading"
    :title="$t('ai_search_button_tooltip', [engineName])"
    @mousedown.prevent
  >
    <Sparkles v-if="!loading" aria-hidden="true" />
    {{ $t("ai_search_button") }}
  </Button>
</template>

<script setup lang="ts">
import { Button } from "@/components/ui/button";
import { $t } from "@/plugins/i18n";
import { Sparkles } from "@lucide/vue";

defineProps<{
  // the AI service the typed text is sent to
  engineName?: string;
  loading: boolean;
}>();
</script>

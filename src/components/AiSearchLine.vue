<template>
  <!-- the list would open its highlighted row on an enter meant for these buttons -->
  <div
    data-testid="ai-search-line"
    class="flex flex-wrap items-center gap-1.5 px-3 pt-3 pb-1 text-sm"
    @keydown.enter.stop
  >
    <Sparkles class="text-primary size-4 shrink-0" aria-hidden="true" />
    <span role="status" class="mr-1 min-w-0 break-words">
      {{ text }}
    </span>
    <template v-if="line.kind === 'searched'">
      <CommandCenterChip
        v-for="(suggestion, index) in otherSuggestions"
        :key="index"
        class="max-w-full truncate"
        @click="emit('searchSuggestion', suggestion, $event)"
      >
        {{ suggestionLabel(suggestion) }}
      </CommandCenterChip>
      <CommandCenterChip
        class="max-w-full truncate"
        @click="emit('searchTypedText', $event)"
      >
        {{ $t("ai_search_instead", [line.typedText.trim()]) }}
      </CommandCenterChip>
    </template>
  </div>
</template>

<script setup lang="ts">
import CommandCenterChip from "@/components/CommandCenterChip.vue";
import type { AiSearchLine } from "@/composables/useAiSearch";
import type { AISearchSuggestion } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { Sparkles } from "@lucide/vue";
import { computed } from "vue";

const props = defineProps<{
  line: AiSearchLine;
}>();

// the click event tells which button was pressed
const emit = defineEmits<{
  searchSuggestion: [suggestion: AISearchSuggestion, event: MouseEvent];
  searchTypedText: [event: MouseEvent];
}>();

const text = computed(() => {
  const { line } = props;
  if (line.kind === "searched")
    return $t("ai_search_searched_for", [suggestionLabel(line.current)]);
  if (line.kind === "failed") return line.reason ?? $t("ai_search_failed");
  return $t("ai_search_no_suggestion");
});

const otherSuggestions = computed(() => {
  const { line } = props;
  if (line.kind !== "searched") return [];
  return line.suggestions.filter((suggestion) => suggestion !== line.current);
});

const suggestionLabel = (suggestion: AISearchSuggestion): string =>
  suggestion.artist
    ? `${suggestion.name}, ${suggestion.artist}`
    : suggestion.name;
</script>

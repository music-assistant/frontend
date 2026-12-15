<template>
  <div class="flex min-h-10 items-center gap-1 border-b px-3 py-1">
    <Checkbox
      :model-value="allSelected"
      :disabled="disabled || total === 0"
      :aria-label="$t('providers.creative_tonie.selection.all')"
      @click.stop.prevent="toggleAll"
    />
    <span class="ml-2 min-w-0 flex-1 truncate text-xs text-muted-foreground">
      {{
        count
          ? $t("providers.creative_tonie.selection.count", [count])
          : $t("providers.creative_tonie.selection.hint")
      }}
    </span>
    <Button
      v-for="action in actions"
      :key="action.label"
      variant="ghost"
      size="icon-sm"
      :disabled="disabled || action.disabled"
      :aria-label="$t(action.label)"
      :title="$t(action.label)"
      @click="action.run"
    >
      <component :is="action.icon" class="size-4" />
    </Button>
  </div>
</template>

<script setup lang="ts">
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { $t } from "@/plugins/i18n";
import { ArrowDown, ArrowUp, Pencil, Trash2 } from "@lucide/vue";
import { computed } from "vue";

const props = defineProps<{
  count: number;
  total: number;
  allSelected: boolean;
  // the draft is being saved
  disabled: boolean;
}>();

const emit = defineEmits<{
  all: [];
  clear: [];
  up: [];
  down: [];
  rename: [];
  remove: [];
}>();

function toggleAll(): void {
  if (props.allSelected) emit("clear");
  else emit("all");
}

const actions = computed(() => [
  {
    label: "providers.creative_tonie.draft.move_up",
    icon: ArrowUp,
    disabled: props.count === 0,
    run: () => emit("up"),
  },
  {
    label: "providers.creative_tonie.draft.move_down",
    icon: ArrowDown,
    disabled: props.count === 0,
    run: () => emit("down"),
  },
  {
    label: "providers.creative_tonie.draft.rename",
    icon: Pencil,
    disabled: props.count !== 1,
    run: () => emit("rename"),
  },
  {
    label: "providers.creative_tonie.draft.remove",
    icon: Trash2,
    disabled: props.count === 0,
    run: () => emit("remove"),
  },
]);
</script>

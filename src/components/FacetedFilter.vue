<template>
  <Popover @update:open="onOpenChange">
    <PopoverTrigger as-child>
      <!-- custom trigger (e.g. a compact icon button inside an input) -->
      <slot name="trigger">
        <Button variant="outline" class="border-dashed">
          <PlusCircle class="h-4 w-4" />
          {{ title }}
          <template v-if="selectedCount > 0">
            <Separator orientation="vertical" class="mx-2 h-4" />
            <Badge
              class="lg:hidden font-medium rounded-[6px]"
              :aria-label="
                $t('faceted_filter.selected', { count: selectedCount })
              "
            >
              {{ $t("faceted_filter.selected", { count: selectedCount }) }}
            </Badge>
            <div class="hidden space-x-1 lg:flex">
              <Badge v-if="selectedCount > 2" class="rounded-[6px] gap-2">
                {{ $t("faceted_filter.selected", { count: selectedCount }) }}
                <button
                  type="button"
                  :aria-label="$t('faceted_filter.clear_all_for', { title })"
                  class="flex items-center justify-center cursor-pointer hover:opacity-70"
                  @click.stop="clear"
                >
                  <X class="size-2.5" />
                </button>
              </Badge>
              <template v-else>
                <Badge
                  v-for="opt in selectedOptionLabels"
                  :key="opt.value"
                  class="font-medium rounded-[6px] gap-2"
                >
                  {{ opt.label }}
                  <button
                    type="button"
                    :aria-label="
                      $t('faceted_filter.remove_filter', { label: opt.label })
                    "
                    class="flex items-center justify-center cursor-pointer hover:opacity-70"
                    @click.stop="removeFilter(opt.value)"
                  >
                    <X class="size-2.5" />
                  </button>
                </Badge>
              </template>
            </div>
          </template>
        </Button>
      </slot>
    </PopoverTrigger>
    <PopoverContent
      class="w-[220px] p-0"
      :class="{
        'md:w-(--reka-popover-trigger-width) md:min-w-[220px]':
          matchTriggerWidth,
      }"
      :align="align ?? 'start'"
      @open-auto-focus="preventOnScreenKeyboardOnOpen"
    >
      <div class="faceted-filter-content">
        <template v-if="toggles?.length">
          <div
            v-for="toggleOption in toggles"
            :key="toggleOption.id"
            class="flex items-center justify-between gap-3 px-1.5 py-1"
          >
            <Label :for="toggleControlId(toggleOption.id)" class="font-normal">
              {{ toggleOption.label }}
            </Label>
            <Switch
              :id="toggleControlId(toggleOption.id)"
              :model-value="toggleOption.active"
              @update:model-value="
                (active: boolean) => emit('toggle', toggleOption.id, active)
              "
            />
          </div>
          <Separator v-if="options.length" />
        </template>
        <Input
          v-if="showSearch"
          v-model="search"
          :placeholder="title"
          :aria-label="$t('faceted_filter.search_for', { title })"
          class="mb-2 h-8"
        />
        <div v-if="options.length" class="faceted-filter-list">
          <div
            v-for="option in filteredOptions"
            :key="option.value"
            class="faceted-filter-item"
            role="checkbox"
            :aria-checked="selectedSet.has(option.value)"
            tabindex="0"
            @click="toggle(option.value)"
            @keydown.space.prevent="toggle(option.value)"
            @keydown.enter.prevent="toggle(option.value)"
          >
            <Checkbox
              :model-value="selectedSet.has(option.value)"
              class="mr-2 pointer-events-none"
              tabindex="-1"
              aria-hidden="true"
            />
            <span class="truncate">
              {{ option.label }}
            </span>
          </div>
        </div>
        <button
          v-if="selectedCount > 0"
          type="button"
          class="faceted-filter-clear"
          :aria-label="$t('faceted_filter.clear_for', { title })"
          @click="clear"
        >
          {{ $t("faceted_filter.clear") }}
        </button>
      </div>
    </PopoverContent>
  </Popover>
</template>

<script setup lang="ts" generic="TValue extends string">
import { PlusCircle, X } from "@lucide/vue";
import type { HTMLAttributes } from "vue";
import { computed, ref, useId } from "vue";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { preventOnScreenKeyboardOnOpen } from "@/helpers/dialog_focus";

interface FacetedOption {
  label: string;
  value: TValue;
}

interface FacetedToggle {
  id: string;
  label: string;
  active: boolean;
}

const props = defineProps<{
  title: string;
  options: FacetedOption[];
  modelValue: TValue[];
  /** On/off switches shown above the options. */
  toggles?: FacetedToggle[];
  class?: HTMLAttributes["class"];
  /**
   * The edge of the trigger the menu lines up with. A trigger at the end of a
   * row grows towards its start as filters are picked, so its menu lines up
   * with the end, or it slides away under the pointer.
   */
  align?: "start" | "end";
  /** Opens the menu as wide as its trigger on desktop (at least 220px), for a full-width field. */
  matchTriggerWidth?: boolean;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: TValue[]): void;
  (e: "toggle", id: string, active: boolean): void;
  (e: "update:open", open: boolean): void;
}>();

// a list this short is quicker to scan than to search - and on a touch device
// a search field opens the on-screen keyboard on top of the options
const MAX_OPTIONS_WITHOUT_SEARCH = 8;

const search = ref("");

const idPrefix = useId();

const showSearch = computed(
  () => props.options.length > MAX_OPTIONS_WITHOUT_SEARCH,
);

const selectedSet = computed(() => new Set(props.modelValue || []));

const selectedCount = computed(() => selectedSet.value.size);

const selectedOptionLabels = computed(() =>
  props.options.filter((opt) => selectedSet.value.has(opt.value)),
);

const filteredOptions = computed(() => {
  const term = showSearch.value ? search.value.toLowerCase().trim() : "";
  if (!term) return props.options;
  return props.options.filter((opt) => opt.label.toLowerCase().includes(term));
});

const toggle = (value: TValue) => {
  const next = new Set(selectedSet.value);
  if (next.has(value)) {
    next.delete(value);
  } else {
    next.add(value);
  }
  emit("update:modelValue", Array.from(next));
};

const removeFilter = (value: TValue) => {
  const next = new Set(selectedSet.value);
  next.delete(value);
  emit("update:modelValue", Array.from(next));
};

const clear = () => {
  emit("update:modelValue", []);
};

const toggleControlId = (toggleId: string) => `${idPrefix}-${toggleId}`;

// only the popover content unmounts on close, so a term left in the field has to
// be dropped by hand - on open, to leave the closing animation on the list the
// user last saw
const onOpenChange = (open: boolean) => {
  if (open) search.value = "";
  emit("update:open", open);
};
</script>

<style scoped>
.faceted-filter-content {
  padding: 8px 10px 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.faceted-filter-list {
  max-height: 260px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.faceted-filter-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 4px 6px;
  border-radius: 4px;
  background: transparent;
  border: none;
  cursor: pointer;
  text-align: left;
}

.faceted-filter-item:hover {
  background-color: color-mix(in srgb, var(--foreground) 4%, transparent);
}

.faceted-filter-clear {
  margin-top: 4px;
  width: 100%;
  padding: 4px 6px;
  font-size: 0.8rem;
  border-radius: 4px;
  border: none;
  background: transparent;
  color: color-mix(in srgb, var(--foreground) 70%, transparent);
  cursor: pointer;
}

.faceted-filter-clear:hover {
  background-color: color-mix(in srgb, var(--foreground) 4%, transparent);
}
</style>

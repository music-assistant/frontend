<template>
  <LabeledField :label="label" :input-id="inputId" :error-id="errorId">
    <Combobox
      :model-value="selectedId"
      :disabled="disabled"
      open-on-click
      ignore-filter
      @update:model-value="onPick"
      @update:open="onOpenChange"
    >
      <!-- as tall as the select fields of the form -->
      <ComboboxAnchor class="py-0.5">
        <component
          :is="selectedIcon"
          v-if="selectedIcon"
          class="text-foreground size-5"
        />
        <ComboboxInput
          :id="inputId"
          :display-value="iconName"
          :placeholder="placeholder"
          :aria-describedby="describedBy"
          @focus="selectText"
          @click="selectText"
          @input="onInput"
        />
        <Button
          v-if="showClear"
          type="button"
          variant="ghost"
          size="icon"
          class="text-muted-foreground size-6"
          :aria-label="$t('settings.clear_value', [label])"
          @click="onClear"
        >
          <X class="size-3.5" />
        </Button>
        <ComboboxTrigger :aria-label="$t('tooltip.open_options')" />
      </ComboboxAnchor>
      <ComboboxList>
        <ComboboxEmpty>{{ $t("no_content") }}</ComboboxEmpty>
        <ComboboxItem
          v-for="item of filteredItems"
          :key="item.value"
          :value="item.value"
          :text-value="item.title"
        >
          <component :is="getLucideIcon(item.value)" class="size-5" />
          {{ item.title }}
          <ComboboxItemIndicator />
        </ComboboxItem>
      </ComboboxList>
    </Combobox>
  </LabeledField>
</template>

<script setup lang="ts">
import { Button } from "@/components/ui/button";
import {
  Combobox,
  ComboboxAnchor,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxList,
  ComboboxTrigger,
} from "@/components/ui/combobox";
import { useDescribedBy } from "@/composables/useFieldHelp";
import { getLucideIcon, PLAYER_ICON_OPTIONS } from "@/helpers/icon";
import type { ConfigValueType } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { X } from "@lucide/vue";
import { computed, nextTick, ref, useId } from "vue";
import LabeledField from "./LabeledField.vue";

const props = defineProps<{
  label: string;
  value?: ConfigValueType;
  placeholder?: string;
  disabled?: boolean;
}>();

const emit = defineEmits<{
  "update:value": [value: ConfigValueType];
  clear: [];
}>();

const inputId = useId();
const errorId = useId();
const describedBy = useDescribedBy();
// what the user typed since the list opened, not the name the field shows
const searchQuery = ref("");

const selectedId = computed(() =>
  typeof props.value === "string" && props.value ? props.value : undefined,
);

const iconName = (id: string | undefined) =>
  PLAYER_ICON_OPTIONS.find((o) => o.id === id)?.name ?? id ?? "";

const selectedIcon = computed(() => getLucideIcon(selectedId.value));

const showClear = computed(() => !!selectedId.value && !props.disabled);

// The picker only offers the canonical ids of the shared icon set. With no
// query, all icons are listed in manifest (category) order; a query ranks
// them by id, display name and keywords.
const filteredItems = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();

  const options = PLAYER_ICON_OPTIONS.map((o) => ({
    value: o.id,
    title: o.name,
    option: o,
  }));
  if (!q) return options;

  return options
    .flatMap((item) => {
      const { id, name, keywords } = item.option;
      const idParts = id.split("-");
      let rank: number;
      if (idParts.includes(q)) {
        rank = 1;
      } else if (id.startsWith(q) || name.toLowerCase().startsWith(q)) {
        rank = 2;
      } else if (idParts.some((p) => p.startsWith(q))) {
        rank = 3;
      } else if (
        id.includes(q) ||
        name.toLowerCase().includes(q) ||
        keywords.some((k) => k.includes(q))
      ) {
        rank = 4;
      } else {
        return [];
      }
      return [{ rank, item }];
    })
    .sort((a, b) => a.rank - b.rank)
    .map((e) => e.item);
});

// selected text is replaced by the first key typed, which starts a new search
const selectText = (event: Event) => {
  if (!searchQuery.value) (event.target as HTMLInputElement).select();
};

const onInput = (event: Event) => {
  searchQuery.value = (event.target as HTMLInputElement).value;
};

const onOpenChange = (open: boolean) => {
  if (!open) searchQuery.value = "";
};

const onPick = (value: unknown) => {
  searchQuery.value = "";
  emit("update:value", typeof value === "string" ? value : null);
};

const onClear = async () => {
  searchQuery.value = "";
  emit("clear");
  await nextTick();
  document.getElementById(inputId)?.focus();
};
</script>

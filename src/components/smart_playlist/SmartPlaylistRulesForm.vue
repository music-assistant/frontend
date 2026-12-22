<template>
  <TooltipProvider :delay-duration="150">
    <div class="flex flex-col gap-5">
      <SmartPlaylistTypeSelector
        v-if="!lockType"
        :model-value="form.mode.value"
        @update:model-value="form.setMode"
      />
      <div
        v-else
        class="flex items-center gap-2 rounded-md border bg-muted/40 px-3 py-2"
      >
        <component :is="modeIcon" class="h-3.5 w-3.5 text-muted-foreground" />
        <span class="text-xs font-medium text-muted-foreground">
          {{ modeLabel }}
        </span>
      </div>

      <SmartPlaylistItemsSection
        v-if="form.mode.value === 'seed'"
        :seed-items="form.seedItems"
        :invalid="form.seedInvalid.value"
      />
      <SmartPlaylistItemsSection
        v-if="form.mode.value === 'sources'"
        :seed-items="form.sourceItems"
        :source-folders="form.sourceFolders.value"
        :invalid="form.seedInvalid.value"
        source-mode
        @add-folder="
          (folder) =>
            (form.sourceFolders.value = [...form.sourceFolders.value, folder])
        "
        @remove-folder="
          (id) =>
            (form.sourceFolders.value = form.sourceFolders.value.filter(
              (folder) => folder.id !== id,
            ))
        "
      />
      <div v-if="form.mode.value === 'sources'" class="flex flex-col gap-2">
        <div class="flex items-center gap-2">
          <Checkbox
            :id="orderCheckboxId"
            :model-value="form.preserveSourceOrder.value"
            @update:model-value="
              (value) => (form.preserveSourceOrder.value = value === true)
            "
          />
          <Label :for="orderCheckboxId">
            {{ $t("smart_playlist.preserve_source_order") }}
          </Label>
        </div>
        <p
          v-if="form.preserveSourceOrder.value"
          class="text-xs text-muted-foreground"
        >
          {{ $t("smart_playlist.source_order_hint") }}
        </p>
      </div>
      <p
        v-if="form.mode.value === 'sources' && !form.preserveSourceOrder.value"
        class="text-xs text-muted-foreground"
      >
        {{ $t("smart_playlist.sources_limit_hint") }}
      </p>

      <Separator />

      <SmartPlaylistRulesList
        :mode="form.mode.value"
        :rules="form.rules.value"
        :logic="form.logic.value"
        :available-fields="form.availableFields.value"
        :genre-options="form.genreOptions.value"
        :album-type-options="form.albumTypeOptions.value"
        :invalid-rule-uids="form.invalidRuleUids.value"
        @update:logic="(v) => (form.logic.value = v)"
        @add-rule="form.addRule"
        @remove-rule="form.removeRule"
        @update-rule="onUpdateRule"
      />
    </div>
  </TooltipProvider>
</template>

<script setup lang="ts">
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { TooltipProvider } from "@/components/ui/tooltip";
import {
  useSmartPlaylistRulesForm,
  type RuleRow,
  type SmartPlaylistRulesFormInit,
} from "@/composables/smart-playlist/useSmartPlaylistRulesForm";
import type { SmartPlaylistRules } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { Library, ListChecks, Sparkles } from "@lucide/vue";
import { computed, useId } from "vue";
import SmartPlaylistRulesList from "./SmartPlaylistRulesList.vue";
import SmartPlaylistItemsSection from "./SmartPlaylistItemsSection.vue";
import SmartPlaylistTypeSelector from "./SmartPlaylistTypeSelector.vue";

type Props = SmartPlaylistRulesFormInit & {
  lockType?: boolean;
};

const props = withDefaults(defineProps<Props>(), {
  initialRules: null,
  initialSourceMode: false,
  initialArtistItems: () => [],
  initialAlbumItems: () => [],
  initialExcludedArtistItems: () => [],
  initialExcludedAlbumItems: () => [],
  initialSourcePlaylistDynamics: () => ({}),
  lockType: false,
});

const emit = defineEmits<{
  (
    e: "trackCountUpdate",
    count: number | null,
    duration: number | null,
    counting: boolean,
  ): void;
}>();

const form = useSmartPlaylistRulesForm(props, (count, duration, counting) => {
  emit("trackCountUpdate", count, duration, counting);
});
const orderCheckboxId = useId();

const modeIcon = computed(
  () =>
    ({ library: Library, seed: Sparkles, sources: ListChecks })[
      form.mode.value
    ],
);
const modeLabel = computed(() => $t(`smart_playlist.type_${form.mode.value}`));

function onUpdateRule(uid: string, patch: Partial<RuleRow>) {
  const idx = form.rules.value.findIndex((r) => r.uid === uid);
  if (idx < 0) return;
  form.rules.value[idx] = { ...form.rules.value[idx], ...patch };
  form.clearRuleValidation(uid);
}

defineExpose<{
  getFinalRules: () => SmartPlaylistRules;
  validate: () => string[];
  mode: typeof form.mode;
  hasChanges: typeof form.hasChanges;
}>({
  getFinalRules: form.getFinalRules,
  validate: form.validate,
  mode: form.mode,
  hasChanges: form.hasChanges,
});
</script>

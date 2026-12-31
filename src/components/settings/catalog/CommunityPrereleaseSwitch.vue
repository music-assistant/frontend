<template>
  <Field
    orientation="horizontal"
    class="gap-3 rounded-lg border p-4"
    data-testid="community-prereleases"
  >
    <FieldContent>
      <FieldLabel :for="switchId">
        {{ $t("settings.catalog.community.prereleases") }}
      </FieldLabel>
      <FieldDescription :id="hintId">{{ hint }}</FieldDescription>
    </FieldContent>
    <Spinner v-if="saving" />
    <Switch
      :id="switchId"
      :model-value="!!provider.prereleases"
      :disabled="saving"
      :aria-describedby="hintId"
      data-testid="community-prereleases-switch"
      @update:model-value="emit('change', $event)"
    />
  </Field>
</template>

<script setup lang="ts">
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
} from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import type { CommunityProvider } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { computed, useId } from "vue";

interface Props {
  // the installed one
  provider: CommunityProvider;
  // whether the switch is being saved
  saving: boolean;
}

const props = defineProps<Props>();

const emit = defineEmits<{
  (e: "change", value: boolean): void;
}>();

const switchId = useId();
const hintId = useId();

const hint = computed(() =>
  props.provider.prerelease_version
    ? $t("settings.catalog.community.prereleases_hint", {
        version: props.provider.prerelease_version,
      })
    : $t("settings.catalog.community.prereleases_hint_none"),
);
</script>

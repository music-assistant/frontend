<template>
  <div ref="fieldRef" class="min-w-0 flex-1" :data-field-kind="kind">
    <div v-if="kind === 'divider'" class="py-2">
      <Separator />
      <span v-if="confEntry.label" class="mt-3 block text-sm font-semibold">
        {{ confEntry.label }}
      </span>
    </div>

    <LabelField v-else-if="kind === 'label'" :text="displayLabel" />

    <AlertField v-else-if="kind === 'alert'" :text="displayLabel" />

    <!-- presentational, e.g. a pairing QR code -->
    <div v-else-if="kind === 'image'" class="flex justify-center py-2">
      <img
        v-if="imageSrc"
        :src="imageSrc"
        :alt="displayLabel"
        loading="lazy"
        class="max-h-[260px] max-w-full rounded-lg"
      />
    </div>

    <div v-else-if="kind === 'action'" class="flex items-center gap-1.5">
      <Button
        type="button"
        :variant="confEntry.destructive ? 'destructive' : 'outline'"
        class="my-2 h-auto min-h-9 max-w-full min-w-0 shrink py-1.5 whitespace-normal"
        :disabled="isFieldDisabled"
        :aria-describedby="describedBy"
        @click="onAction"
      >
        {{ displayActionLabel }}
      </Button>
      <AdvancedTag />
    </div>

    <!-- Home Assistant entity picker for a single player control -->
    <HassControlPickerField
      v-else-if="isHassControlPickerEntry(confEntry)"
      :entry="confEntry"
      :disabled="isFieldDisabled"
      @set-entry-value="
        (key: string, value: ConfigValueType, label?: string) =>
          emit('setEntryValue', key, value, label)
      "
    />

    <!-- Home Assistant control entities: current selection plus an entity picker -->
    <HassControlsField
      v-else-if="kind === 'hass_controls'"
      :entry="confEntry"
      :label="displayLabel"
      :disabled="isFieldDisabled"
      @update:value="onUpdateValue($event)"
    />

    <label
      v-else-if="kind === 'boolean'"
      class="flex min-h-10 cursor-pointer items-center gap-3 py-2 text-sm has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50"
    >
      <Checkbox
        :model-value="confEntry.value === true"
        :disabled="isFieldDisabled"
        :aria-describedby="describedBy"
        @update:model-value="$emit('update:value', $event === true)"
      />
      <span class="flex min-w-0 items-center gap-1.5">
        <span class="min-w-0">{{ displayLabel }}</span>
        <AdvancedTag />
      </span>
    </label>

    <SliderField
      v-else-if="kind === 'slider' && confEntry.range"
      :label="displayLabel"
      :value="confEntry.value"
      :min="confEntry.range[0]"
      :max="confEntry.range[1]"
      :float="confEntry.type === ConfigEntryType.FLOAT"
      :step="confEntry.step ?? undefined"
      :disabled="isFieldDisabled"
      @update:value="$emit('update:value', $event)"
    />

    <TextField
      v-else-if="kind === 'secret'"
      type="password"
      :label="displayLabel"
      :value="confEntry.value"
      :readonly="!!confEntry.action"
      :disabled="isFieldDisabled"
      :required="confEntry.required"
      :error="shownError"
      :password-visible="showPasswordValues"
      :password-toggle="canRevealPassword"
      clearable
      @update:value="onUpdateValue($event)"
      @clear="onClear"
      @blur="onBlur"
      @toggle-password="emit('togglePassword')"
    />

    <!-- one box per code character -->
    <PairingCodeField
      v-else-if="kind === 'pairing_code'"
      :entry="confEntry"
      :label="displayLabel"
      :disabled="isFieldDisabled"
      @update:value="onUpdateValue($event)"
    />

    <!-- folder on one of the server's storage locations -->
    <FolderPickerField
      v-else-if="kind === 'folder'"
      :entry="confEntry"
      :label="displayLabel"
      :disabled="isFieldDisabled"
      @update:value="onUpdateValue($event)"
    />

    <!-- one button per option -->
    <RadioGroupField
      v-else-if="kind === 'expanded_options'"
      :label="displayLabel"
      :options="displayOptions"
      :value="confEntry.value"
      :disabled="isFieldDisabled"
      @update:value="onUpdateValue($event)"
    />

    <SelectField
      v-else-if="kind === 'select'"
      :label="displayLabel"
      :options="displayOptions"
      :value="selectValue"
      :multiple="!!confEntry.multi_value"
      :clearable="clearable"
      :disabled="isFieldDisabled"
      :required="confEntry.required"
      :error="shownError"
      :hint-id="hintId"
      @update:value="onUpdateValue($event)"
      @clear="onClear"
      @blur="onBlur"
    />

    <TextField
      v-else-if="kind === 'number'"
      type="number"
      :step="confEntry.type === ConfigEntryType.FLOAT ? 'any' : undefined"
      :label="displayLabel"
      :value="confEntry.value"
      :placeholder="confEntry.default_value?.toString()"
      :disabled="isFieldDisabled"
      :required="confEntry.required"
      :clearable="!confEntry.required"
      :error="shownError"
      @update:value="onUpdateValue($event)"
      @clear="onClear"
      @blur="onBlur"
    />

    <IconField
      v-else-if="kind === 'icon'"
      :label="displayLabel"
      :value="confEntry.value"
      :placeholder="confEntry.default_value?.toString()"
      :disabled="isFieldDisabled"
      @update:value="onUpdateValue($event)"
      @clear="onClear"
    />

    <StringListField
      v-else-if="kind === 'string_list'"
      :label="displayLabel"
      :value="confEntry.value"
      :disabled="isFieldDisabled"
      :required="confEntry.required"
      :error="shownError"
      @update:value="onUpdateValue($event)"
      @clear="onClear"
      @blur="onBlur"
    />

    <TextAreaField
      v-else-if="kind === 'text_area'"
      :label="displayLabel"
      :value="confEntry.value"
      :placeholder="confEntry.default_value?.toString()"
      :disabled="isFieldDisabled"
      :required="confEntry.required"
      :error="shownError"
      @update:value="onUpdateValue($event)"
      @blur="onBlur"
    />

    <TextField
      v-else
      type="text"
      :label="displayLabel"
      :value="confEntry.value"
      :placeholder="confEntry.default_value?.toString()"
      :readonly="!!confEntry.action"
      :disabled="isFieldDisabled"
      :required="confEntry.required"
      :error="shownError"
      clearable
      @update:value="onUpdateValue($event)"
      @clear="onClear"
      @blur="onBlur"
    />

    <!-- a field with its label above the control has its help between the two -->
    <FieldHelp
      v-if="HELP_BELOW_KINDS.has(kind)"
      :class="{ 'pl-7': kind === 'boolean' }"
    />
    <p
      v-if="shownError && !VALIDATED_KINDS.has(kind)"
      class="text-destructive m-0 text-sm"
    >
      {{ shownError }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import { useConfigFieldValidation } from "@/composables/useConfigFormValidation";
import { useDescribedBy } from "@/composables/useFieldHelp";
import {
  ConfigEntryUI,
  isHassControlPickerEntry,
} from "@/helpers/config_entry_ui";
import {
  configFieldKind,
  type ConfigFieldKind,
  configFieldOptions,
  CONTROLLESS_KINDS,
  hasNoOtherChoice,
  isRequiredValueMissing,
  VALIDATED_KINDS,
} from "@/helpers/config_field";
import { isEmbeddedImage } from "@/helpers/utils";
import {
  ConfigEntryType,
  ConfigValueType,
  SECURE_STRING_SUBSTITUTE,
} from "@/plugins/api/interfaces";
import { eventbus } from "@/plugins/eventbus";
import { $t } from "@/plugins/i18n";
import { computed, useTemplateRef } from "vue";
import AdvancedTag from "./fields/AdvancedTag.vue";
import AlertField from "./fields/AlertField.vue";
import FieldHelp from "./fields/FieldHelp.vue";
import FolderPickerField from "./fields/FolderPickerField.vue";
import HassControlPickerField from "./fields/HassControlPickerField.vue";
import HassControlsField from "./fields/HassControlsField.vue";
import IconField from "./fields/IconField.vue";
import LabelField from "./fields/LabelField.vue";
import PairingCodeField from "./fields/PairingCodeField.vue";
import RadioGroupField from "./fields/RadioGroupField.vue";
import SelectField from "./fields/SelectField.vue";
import SliderField from "./fields/SliderField.vue";
import StringListField from "./fields/StringListField.vue";
import TextAreaField from "./fields/TextAreaField.vue";
import TextField from "./fields/TextField.vue";

// the kinds of field without a label above a control, which have their help at the end
const HELP_BELOW_KINDS: ReadonlySet<ConfigFieldKind> = new Set([
  ...CONTROLLESS_KINDS,
  "action",
  "hass_control_picker",
  "boolean",
]);

const props = withDefaults(
  defineProps<{
    confEntry: ConfigEntryUI;
    showPasswordValues: boolean;
    disabled?: boolean;
    // domain of the provider this config belongs to; absent for player and core configs
    providerDomain?: string;
    // false leaves out the clear button of a dropdown, for a value that must stay set
    clearable?: boolean;
    // the id of a text beside the field that describes its dropdown
    hintId?: string;
    // why the server refused the value
    error?: string;
  }>(),
  {
    disabled: false,
    providerDomain: undefined,
    clearable: true,
    hintId: undefined,
    error: undefined,
  },
);

const emit = defineEmits<{
  (e: "togglePassword"): void;
  (e: "action"): void;
  (e: "update:value", value: ConfigValueType): void;
  // set the value of another entry on the same form
  (
    e: "setEntryValue",
    key: string,
    value: ConfigValueType,
    label?: string,
  ): void;
}>();

const kind = computed(() =>
  configFieldKind(props.confEntry, props.providerDomain),
);

const noOtherChoice = computed(() => hasNoOtherChoice(props.confEntry));

const isFieldDisabled = computed(
  () => props.disabled || !!props.confEntry.read_only || noOtherChoice.value,
);

// a fixed dropdown shows the value that applies, also while it is unset
const selectValue = computed(() =>
  noOtherChoice.value
    ? (props.confEntry.value ?? props.confEntry.default_value)
    : props.confEntry.value,
);

// a disabled field can not be filled in, so it never blocks a save, as for the
// save button
const validation = useConfigFieldValidation(
  () =>
    !isFieldDisabled.value &&
    isRequiredValueMissing(props.confEntry, kind.value),
  () => $t("auth.field_required"),
);

const fieldRef = useTemplateRef<HTMLElement>("fieldRef");

const onBlur = () => {
  // the window lost the focus: the field still has it once the user is back
  if (fieldRef.value?.contains(document.activeElement)) return;
  validation.touch();
};

// one reason at a time: a value that is missing now outdates what the server said
const shownError = computed(() => validation.error.value ?? props.error);

const describedBy = useDescribedBy();

// Only surface an <img> when a source is actually available; otherwise the
// element would render as a broken image (both value and default missing).
// A provider's image is only drawn when embedded, so it loads nothing remote.
const imageSrc = computed(() => {
  const src = props.confEntry.value ?? props.confEntry.default_value;
  return typeof src === "string" && isEmbeddedImage(src) ? src : undefined;
});

// a stored secret only reads back as a placeholder, which there is no use in showing
const canRevealPassword = computed(
  () =>
    props.showPasswordValues ||
    !(
      typeof props.confEntry.value === "string" &&
      props.confEntry.value.includes(SECURE_STRING_SUBSTITUTE)
    ),
);

// Labels arrive display-ready: server-provided entries are resolved server-side for the
// connection locale, and frontend-only entries are translated where they are constructed.
// An empty label is a deliberate "no label"; only a missing one falls back to the key.
const displayLabel = computed(
  () => props.confEntry.label ?? props.confEntry.key,
);

const displayActionLabel = computed(
  () =>
    props.confEntry.action_label ||
    props.confEntry.label ||
    props.confEntry.key,
);

const displayOptions = computed(() =>
  configFieldOptions(props.confEntry, $t("settings.default")),
);

const onUpdateValue = (value: ConfigValueType) => {
  validation.touch();
  // When value is cleared (null/undefined/empty array), emit the default value instead
  // For non-required text fields, allow empty strings as a valid value
  if (
    value === null ||
    value === undefined ||
    (value === "" && props.confEntry.required) ||
    (Array.isArray(value) && value.length === 0)
  ) {
    emit("update:value", props.confEntry.default_value);
  } else if (value === "" && kind.value === "number") {
    // an emptied number field has no value, so the server falls back to the default
    emit("update:value", null);
  } else {
    emit("update:value", value);
  }
};

// a destructive action only runs once the user confirms it
const onAction = () => {
  if (!props.confEntry.destructive) {
    emit("action");
    return;
  }
  eventbus.emit("deleteConfirmationDialog", {
    title: displayLabel.value,
    message:
      props.confEntry.description || $t("settings.action_cannot_be_undone"),
    confirmLabel: displayActionLabel.value,
    onConfirm: () => emit("action"),
  });
};

const onClear = () => {
  validation.touch();
  emit("update:value", null);
};
</script>

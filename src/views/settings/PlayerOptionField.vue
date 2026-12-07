<template>
  <SelectField
    v-if="kind === 'select'"
    class="py-2"
    :label="playerOption.name"
    :options="selectOptions"
    :value="playerOption.value"
    @update:value="setOption"
  />

  <label
    v-else-if="kind === 'boolean'"
    class="flex min-h-10 cursor-pointer items-center gap-3 py-2 text-sm"
  >
    <Switch
      :model-value="playerOption.value === true"
      @update:model-value="setOption"
    />
    <span class="min-w-0">{{ playerOption.name }}</span>
  </label>

  <SliderField
    v-else-if="kind === 'slider'"
    class="py-2"
    :label="playerOption.name"
    :value="draft"
    :min="playerOption.min_value!"
    :max="playerOption.max_value!"
    :step="playerOption.step!"
    @update:value="draft = $event"
    @commit="setOption"
  />

  <TextField
    v-else
    class="py-2"
    :label="playerOption.name"
    :value="draft"
    :type="kind === 'number' ? 'number' : 'text'"
    :step="numberStep"
    @update:value="draft = $event"
    @blur="onTextBlur"
  />
</template>

<script setup lang="ts">
import { Switch } from "@/components/ui/switch";
import { playerOptionKind } from "@/helpers/player_option";
import api from "@/plugins/api";
import {
  type ConfigValueOption,
  type ConfigValueType,
  type PlayerOption,
  PlayerOptionType,
} from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { computed, ref, watch } from "vue";
import { toast } from "vue-sonner";
import SelectField from "./fields/SelectField.vue";
import SliderField from "./fields/SliderField.vue";
import TextField from "./fields/TextField.vue";

/** A control that sets a settable player option on the player right away. */
const props = defineProps<{
  playerOption: PlayerOption;
  playerId: string;
}>();

const kind = computed(() => playerOptionKind(props.playerOption));

// what the slider or text field shows while it is being edited, before it is sent
const draft = ref<ConfigValueType>(props.playerOption.value);
watch(
  () => props.playerOption.value,
  (value) => (draft.value = value),
);

// labels and option titles are localized server-side, so the resolved name is rendered directly
const selectOptions = computed<ConfigValueOption[]>(() =>
  (props.playerOption.options ?? []).map((option) => ({
    title: option.name,
    value: option.value,
  })),
);

// an integer without a step of its own still only takes whole numbers
const numberStep = computed(
  () =>
    props.playerOption.step ??
    (props.playerOption.type === PlayerOptionType.INTEGER ? 1 : "any"),
);

// leaving a field without editing it sends nothing
const onTextBlur = () => {
  if (draft.value !== props.playerOption.value) setOption(draft.value);
};

const setOption = async (value: ConfigValueType) => {
  // an emptied field has no value to send, so it shows the player's value again
  if (value === null || value === "" || Array.isArray(value)) {
    draft.value = props.playerOption.value;
    return;
  }
  const key = props.playerOption.key;
  try {
    await api.playerCommandSetOption(props.playerId, key, value);
  } catch {
    draft.value = props.playerOption.value;
    toast.error($t("settings.player_option_error", { key, value }));
  }
};
</script>

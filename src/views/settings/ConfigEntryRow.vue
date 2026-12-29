<template>
  <div
    class="config-entry group/entry mb-4 flex items-start gap-2 last:mb-0 has-[+.config-entry-hass-picker]:mb-2"
    :class="{
      'opacity-90': confEntry.advanced,
      'config-entry-hass-picker': isHassControlPickerEntry(confEntry),
      // the label runs on over the help column (its button and the gap before
      // it), which sits by the control below it
      '[&_[data-field-label]]:-me-11': helpBelowLabel && !inlineHelp,
      // sets the label apart from the help written out below it
      '[&_[data-field-label]]:text-foreground [&_[data-field-label]]:font-medium':
        inlineHelp,
      'flex-wrap': fixedReason,
    }"
  >
    <ConfigEntryField
      :conf-entry="confEntry"
      :show-password-values="showPasswordValues"
      :disabled="disabled"
      :provider-domain="providerDomain"
      :clearable="clearable"
      :hint-id="fixedReason ? hintId : undefined"
      :error="error"
      @toggle-password="emit('toggle-password')"
      @update:value="emit('update:value', $event)"
      @action="emit('action')"
      @set-entry-value="
        (key: string, value: ConfigValueType, label?: string) =>
          emit('set-entry-value', key, value, label)
      "
    />
    <!-- every control row keeps the help column, so the controls of a form end on one line -->
    <div
      v-if="hasAside"
      class="flex shrink-0 items-center gap-2"
      :class="asideOffset"
    >
      <AdvancedTag v-if="advancedInAside" always />
      <!-- a description shows in a popover beside the field; a lone docs link has
           nothing to show inline, so it just opens -->
      <template v-if="!inlineHelp">
        <Popover v-if="hasDescription">
          <PopoverTrigger as-child>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              class="opacity-60 transition-opacity hover:opacity-100"
              :aria-label="$t('tooltip.help')"
            >
              <HelpCircle class="size-5" />
            </Button>
          </PopoverTrigger>
          <PopoverContent
            align="end"
            :collision-padding="8"
            class="flex max-h-[60vh] flex-col gap-2 overflow-y-auto text-sm"
          >
            <MarkdownText :text="confEntry.description" />
            <a
              v-if="hasHelpLink"
              :href="helpLink"
              target="_blank"
              rel="noopener noreferrer"
              class="text-primary self-start underline underline-offset-2"
            >
              {{ $t("read_more") }}
            </a>
          </PopoverContent>
        </Popover>
        <Button
          v-else-if="hasHelpLink"
          as="a"
          :href="helpLink"
          target="_blank"
          rel="noopener noreferrer"
          variant="ghost"
          size="icon"
          class="opacity-60 transition-opacity hover:opacity-100"
          :aria-label="$t('tooltip.help')"
        >
          <HelpCircle class="size-5" />
        </Button>
        <span
          v-else-if="hasControl"
          class="size-9 shrink-0"
          aria-hidden="true"
        ></span>
      </template>
    </div>
    <!-- a line of its own below the field, so the help button stays level with the control -->
    <p
      v-if="fixedReason"
      :id="hintId"
      class="text-muted-foreground -mt-2 mb-0 basis-full text-[10px]"
    >
      {{ fixedReason }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, useId } from "vue";
import MarkdownText from "@/components/MarkdownText.vue";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { provideAdvancedLabel } from "@/composables/useAdvancedLabel";
import { provideFieldHelp } from "@/composables/useFieldHelp";
import { HelpCircle } from "@lucide/vue";
import {
  ConfigEntryUI,
  isHassControlPickerEntry,
} from "@/helpers/config_entry_ui";
import {
  configFieldKind,
  type ConfigFieldKind,
  CONTROLLESS_KINDS,
  fixedChoiceReason,
  showsLabelText,
} from "@/helpers/config_field";
import { getExternalLinkUrl } from "@/helpers/utils";
import { ConfigValueType } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import ConfigEntryField from "./ConfigEntryField.vue";
import AdvancedTag from "./fields/AdvancedTag.vue";

// the kinds of field that have their label on a line above the control
const LABEL_ABOVE_KINDS: ReadonlySet<ConfigFieldKind> = new Set([
  "select",
  "text",
  "secret",
  "number",
  "string_list",
  "text_area",
  "icon",
]);

const props = withDefaults(
  defineProps<{
    confEntry: ConfigEntryUI;
    showPasswordValues: boolean;
    disabled: boolean;
    providerDomain?: string;
    // false leaves out the clear button of a dropdown, for a value that must stay set
    clearable?: boolean;
    // write the help out at the field instead of behind a help button
    inlineHelp?: boolean;
    // why the server refused the value
    error?: string;
  }>(),
  { providerDomain: undefined, clearable: true, error: undefined },
);

const emit = defineEmits<{
  (e: "update:value", value: ConfigValueType): void;
  (e: "toggle-password"): void;
  (e: "action"): void;
  (
    e: "set-entry-value",
    key: string,
    value: ConfigValueType,
    label?: string,
  ): void;
}>();

// description is resolved server-side, or set by the frontend for its own
// settings; an entry carries a description, a docs link, or neither
const hasDescription = computed(() => !!props.confEntry.description?.trim());
// only ever a web URL: getExternalLinkUrl drops other schemes and rewrites the
// docs host on beta builds, matching how provider doc links are opened
const helpLink = computed(() => getExternalLinkUrl(props.confEntry.help_link));
const hasHelpLink = computed(() => !!helpLink.value);

const kind = computed(() =>
  configFieldKind(props.confEntry, props.providerDomain),
);
const hasControl = computed(() => !CONTROLLESS_KINDS.has(kind.value));

// why a dropdown with no other choice holds its value
const fixedReason = computed(() =>
  kind.value === "select" ? fixedChoiceReason(props.confEntry) : undefined,
);
const hintId = useId();

// a field that writes its label out has the Advanced tag beside that label,
// which leaves the width of the row to the control, and an action has it right
// after its button; any other field has it beside the control
const advancedInLabel = computed(
  () =>
    !!props.confEntry.advanced &&
    (showsLabelText(props.confEntry, kind.value) || kind.value === "action"),
);
const advancedInAside = computed(
  () => !!props.confEntry.advanced && !advancedInLabel.value,
);
provideAdvancedLabel(advancedInLabel);

const helpId = useId();
provideFieldHelp(
  computed(() =>
    props.inlineHelp && (hasDescription.value || hasHelpLink.value)
      ? {
          id: helpId,
          description: props.confEntry.description?.trim(),
          link: helpLink.value,
        }
      : undefined,
  ),
);

const hasAside = computed(
  () =>
    advancedInAside.value ||
    (!props.inlineHelp &&
      (hasControl.value || hasDescription.value || hasHelpLink.value)),
);

const helpBelowLabel = computed(() => LABEL_ABOVE_KINDS.has(kind.value));

// lines the tag and help button up with the control
const asideOffset = computed(() => {
  if (helpBelowLabel.value) {
    // level with where the control ends, whatever number of lines the label
    // above it takes: the control ends the field, but for the padding of the
    // field and, once its value is invalid, the line that says why
    return "self-end mb-[0.25rem] group-has-[[aria-invalid=true]]/entry:mb-[2rem]";
  }
  switch (kind.value) {
    case "boolean":
      return "self-center";
    case "action":
      // the button's own margin plus half of what it is taller than the help button
      return "mt-2";
    case "slider":
      // level with the slider row under the label, which has the padding of a
      // labelled field on a wider screen
      return "self-end md:mb-[0.25rem]";
    default:
      return "mt-0";
  }
});
</script>

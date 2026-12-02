<template>
  <div
    class="config-entry group/entry relative mb-4 flex items-start gap-2 last:mb-0 has-[+.config-entry-hass-picker]:mb-2"
    :class="{
      'ps-3 opacity-90 before:absolute before:inset-y-0 before:start-0 before:w-0.5 before:bg-primary/50 has-[+[data-advanced]]:before:-bottom-4':
        confEntry.advanced,
      'config-entry-hass-picker': isHassControlPickerEntry(confEntry),
    }"
    :data-advanced="confEntry.advanced || undefined"
  >
    <!-- a thin line marks an advanced entry, which is set in beside it, and
         runs on through the gap to the next one that is advanced too. It is
         inside the row, as an accordion cuts off what is outside -->
    <span v-if="confEntry.advanced" class="sr-only">
      {{ $t("settings.advanced") }}
    </span>
    <ConfigEntryField
      :conf-entry="confEntry"
      :show-password-values="showPasswordValues"
      :disabled="disabled"
      :provider-domain="providerDomain"
      :clearable="clearable"
      @toggle-password="emit('toggle-password')"
      @update:value="emit('update:value', $event)"
      @action="emit('action')"
      @set-entry-value="
        (key: string, value: ConfigValueType, label?: string) =>
          emit('set-entry-value', key, value, label)
      "
    />
    <div
      v-if="hasDescription || hasHelpLink"
      class="flex shrink-0 items-center gap-2"
      :class="asideOffset"
    >
      <!-- a description shows in a popover beside the field; a lone docs link has
           nothing to show inline, so it just opens -->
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
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import MarkdownText from "@/components/MarkdownText.vue";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { HelpCircle } from "@lucide/vue";
import {
  ConfigEntryUI,
  isHassControlPickerEntry,
} from "@/helpers/config_entry_ui";
import { configFieldKind } from "@/helpers/config_field";
import { getExternalLinkUrl } from "@/helpers/utils";
import { ConfigValueType } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import ConfigEntryField from "./ConfigEntryField.vue";

const props = withDefaults(
  defineProps<{
    confEntry: ConfigEntryUI;
    showPasswordValues: boolean;
    disabled: boolean;
    providerDomain?: string;
    // false leaves out the clear button of a dropdown, for a value that must stay set
    clearable?: boolean;
  }>(),
  { providerDomain: undefined, clearable: true },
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

// lines the help button up with the control
const asideOffset = computed(() => {
  switch (kind.value) {
    case "select":
    case "text":
    case "secret":
    case "number":
    case "string_list":
    case "text_area":
      // level with where the control ends, whatever number of lines the label
      // above it takes: the control ends the field, but for the padding of the
      // field and, once its value is invalid, the line that says why
      return "self-end mb-[0.25rem] group-has-[[aria-invalid=true]]/entry:mb-[2rem]";
    case "boolean":
      return "self-center";
    case "action":
      // the button's own margin plus half of what it is taller than the help button
      return "mt-2";
    case "slider":
      // the slider is under its label on a phone and beside it on a wider screen
      return "self-end min-[601px]:self-center";
    default:
      return "mt-0";
  }
});
</script>

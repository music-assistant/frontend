<template>
  <!-- the text often names a page or a value to copy; global.css disables selection -->
  <div
    v-if="help"
    :id="help.id"
    class="text-muted-foreground flex flex-col gap-1 text-sm leading-relaxed select-text [&_*]:select-text"
    data-testid="field-help"
  >
    <MarkdownText v-if="help.description" :text="help.description" />
    <a
      v-if="help.link"
      :href="help.link"
      target="_blank"
      rel="noopener noreferrer"
      class="text-primary self-start first-letter:uppercase underline underline-offset-2"
    >
      {{ $t("read_more") }}
    </a>
  </div>
</template>

<script setup lang="ts">
import MarkdownText from "@/components/MarkdownText.vue";
import { useFieldHelp } from "@/composables/useFieldHelp";
import { $t } from "@/plugins/i18n";

/** The explanation of a config field, for a form that writes it out. */
const help = useFieldHelp();
</script>

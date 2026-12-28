<script lang="ts" setup>
import { cn } from "@/lib/utils";
import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
  XIcon,
} from "@lucide/vue";
import type { ToasterProps } from "vue-sonner";
import { Toaster as Sonner } from "vue-sonner";

const props = defineProps<ToasterProps>();
</script>

<template>
  <!-- An open modal layer turns pointer events off on the body and closes on a
       pointerdown or a touch click that reaches the document: toasts opt out. -->
  <Sonner
    :class="cn('toaster group pointer-events-auto', props.class)"
    :style="{
      '--normal-bg': 'var(--popover)',
      '--normal-text': 'var(--popover-foreground)',
      '--normal-border': 'var(--border)',
      '--border-radius': 'var(--radius)',
    }"
    v-bind="props"
    @pointerdown.stop
    @click.stop
  >
    <template #success-icon>
      <CircleCheckIcon class="size-4" />
    </template>
    <template #info-icon>
      <InfoIcon class="size-4" />
    </template>
    <template #warning-icon>
      <TriangleAlertIcon class="size-4" />
    </template>
    <template #error-icon>
      <OctagonXIcon class="size-4" />
    </template>
    <template #loading-icon>
      <div>
        <Loader2Icon class="size-4 animate-spin" />
      </div>
    </template>
    <template #close-icon>
      <XIcon class="size-4" />
    </template>
  </Sonner>
</template>

<style>
/*
 * Keep the line breaks of a multi-line message (e.g. a certificate summary
 * reported by a settings action) instead of collapsing them into one run-on line.
 */
[data-sonner-toast] [data-title] {
  white-space: pre-line;
}

/*
 * Make the toast action button read as a darker variant of the toast bg
 * instead of the default high-contrast popover-foreground button.
 * Each toast type swaps the bg/text vars so the button picks up the
 * toast's strong color as its background.
 */
[data-rich-colors="true"][data-sonner-toast][data-type="success"]
  [data-button] {
  background: var(--success-text);
  color: var(--success-bg);
}
[data-rich-colors="true"][data-sonner-toast][data-type="info"] [data-button] {
  background: var(--info-text);
  color: var(--info-bg);
}
[data-rich-colors="true"][data-sonner-toast][data-type="warning"]
  [data-button] {
  background: var(--warning-text);
  color: var(--warning-bg);
}
[data-rich-colors="true"][data-sonner-toast][data-type="error"] [data-button] {
  background: var(--error-text);
  color: var(--error-bg);
}

/*
 * A toast without a type takes its colors from the app's theme. Its close
 * button follows them too, so the cross stays readable in the dark theme.
 */
[data-sonner-toast][data-styled="true"][data-type="default"]
  [data-close-button] {
  border-color: var(--normal-border);
  color: var(--normal-text);
}
[data-sonner-toast][data-styled="true"][data-type="default"]:hover
  [data-close-button]:hover {
  background: var(--accent);
  border-color: var(--normal-border);
}
</style>

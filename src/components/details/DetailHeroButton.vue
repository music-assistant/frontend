<template>
  <TooltipProvider>
    <Tooltip :open="tooltipOpen" @update:open="setTooltipOpen">
      <TooltipTrigger as-child>
        <button
          type="button"
          class="detail-hero-button"
          :class="{
            'detail-hero-button--phone': isPhone,
            'detail-hero-button--pressed': pressed,
          }"
          :disabled="disabled"
          :aria-label="label"
          :aria-pressed="
            pressed === undefined ? undefined : pressed ? 'true' : 'false'
          "
          @click="emit('click', $event)"
        >
          <component :is="icon" :size="isPhone ? 18 : 16" />
          <span ref="labelEl" class="detail-hero-button__label">{{
            label
          }}</span>
        </button>
      </TooltipTrigger>
      <TooltipContent>{{ label }}</TooltipContent>
    </Tooltip>
  </TooltipProvider>
</template>

<script setup lang="ts">
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { isPhoneSizedScreen } from "@/plugins/breakpoint";
import { computed, ref, useTemplateRef, type Component } from "vue";

export interface Props {
  icon: Component;
  // always the accessible name; hidden on a compact hero, where a tooltip shows it instead
  label: string;
  disabled?: boolean;
  // set for a toggle (aria-pressed); when on, the icon takes the primary colour
  pressed?: boolean;
}
withDefaults(defineProps<Props>(), {
  disabled: false,
  pressed: undefined,
});

const emit = defineEmits<{
  (e: "click", event: MouseEvent): void;
}>();

const labelEl = useTemplateRef<HTMLElement>("labelEl");
const tooltipOpen = ref(false);
const isPhone = computed(() => isPhoneSizedScreen());

/** Opens the tooltip only while the container query hides the label. */
const setTooltipOpen = (open: boolean) => {
  tooltipOpen.value = open && labelEl.value?.offsetWidth === 0;
};
</script>

<style scoped>
.detail-hero-button {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 36px;
  padding: 0 12px;
  border: 1px solid rgba(255, 255, 255, 0.25);
  border-radius: 8px;
  background: rgba(0, 0, 0, 0.4);
  color: #fff;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition:
    background-color 0.15s ease,
    border-color 0.15s ease;
}
.detail-hero-button:hover:not(:disabled) {
  border-color: rgb(var(--v-theme-primary));
  background: rgba(var(--v-theme-primary), 0.3);
}
.detail-hero-button:disabled {
  cursor: default;
  opacity: 0.5;
}
.detail-hero-button:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 2px;
}
.detail-hero-button--pressed svg {
  color: rgb(var(--v-theme-primary));
}
.detail-hero-button--phone {
  width: 44px;
  height: 44px;
  padding: 0;
  border-radius: 10px;
}

/* below a wide hero the labels go, leaving icon-only buttons; the play button
   is a separate component and keeps its label as the primary action. Phone
   buttons already carry their own square, larger touch target. */
@container detail-hero (max-width: 1156px) {
  .detail-hero-button__label {
    display: none;
  }
  .detail-hero-button:not(.detail-hero-button--phone) {
    width: 36px;
    padding: 0;
  }
}
</style>

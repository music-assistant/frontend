<template>
  <div data-slot="slide-dots" :class="cn('flex', props.class)">
    <button
      v-for="(label, index) in labels"
      :key="label"
      type="button"
      class="group flex size-6 cursor-pointer items-center justify-center rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      :aria-label="label"
      :aria-current="index === modelValue"
      @click="emit('update:modelValue', index)"
    >
      <span
        class="h-1.5 rounded-full transition-all motion-reduce:transition-none"
        :class="
          index === modelValue
            ? 'w-5 bg-primary'
            : slideDotVariants({ variant })
        "
      ></span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { cn } from "@/lib/utils";
import type { HTMLAttributes } from "vue";
import { slideDotVariants, type SlideDotVariants } from ".";

interface Props {
  // the index of the slide shown
  modelValue: number;
  // one accessible label per dot, each unique, which also sets the number of dots
  labels: string[];
  variant?: SlideDotVariants["variant"];
  class?: HTMLAttributes["class"];
}

const props = defineProps<Props>();

const emit = defineEmits<{
  (e: "update:modelValue", index: number): void;
}>();
</script>

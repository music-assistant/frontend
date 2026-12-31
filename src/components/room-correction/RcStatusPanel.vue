<template>
  <Empty class="gap-4 border-none p-6 md:p-8" :aria-busy="tone === 'busy'">
    <EmptyHeader>
      <EmptyMedia
        variant="icon"
        class="size-12 rounded-full"
        :class="TONE_CLASSES[tone]"
      >
        <Spinner v-if="tone === 'busy'" class="size-6" />
        <component :is="icon" v-else-if="icon" class="size-6" />
      </EmptyMedia>
      <EmptyTitle class="text-base" aria-live="polite">{{ title }}</EmptyTitle>
      <EmptyDescription v-if="description">{{ description }}</EmptyDescription>
    </EmptyHeader>
    <EmptyContent v-if="$slots.default" class="max-w-md text-left">
      <slot />
    </EmptyContent>
  </Empty>
</template>

<script setup lang="ts">
import type { Component } from "vue";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";

type Tone = "busy" | "success" | "warning";

defineProps<{
  tone: Tone;
  title: string;
  description?: string;
  icon?: Component;
}>();

const TONE_CLASSES: Record<Tone, string> = {
  busy: "bg-muted text-muted-foreground",
  success: "bg-primary/10 text-primary",
  warning: "bg-warning/15 text-warning",
};
</script>

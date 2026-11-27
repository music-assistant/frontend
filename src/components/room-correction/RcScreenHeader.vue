<template>
  <div class="flex min-h-12 min-w-0 items-center gap-3">
    <span
      class="grid size-12 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"
    >
      <Armchair class="size-6" />
    </span>
    <div class="grid min-w-0 gap-1">
      <h1
        class="flex flex-wrap items-center gap-2 text-lg leading-tight font-semibold"
      >
        {{ title }}
        <Badge variant="outline">
          {{ $t("settings.stage.options.experimental") }}
        </Badge>
      </h1>
      <p class="truncate text-sm text-muted-foreground">{{ subtitle }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Armchair } from "@lucide/vue";
import { Badge } from "@/components/ui/badge";

defineProps<{
  title: string;
  subtitle: string;
}>();
</script>

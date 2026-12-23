<template>
  <div class="flex min-h-12 min-w-0 items-center gap-3">
    <!-- not rounded-xl: Vuetify has a class of that name, which makes it a circle -->
    <span
      class="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary"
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

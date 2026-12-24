<template>
  <div class="flex min-h-12 min-w-0 items-center gap-3">
    <Button
      v-if="back"
      variant="ghost"
      size="icon"
      class="-ml-2 shrink-0"
      :aria-label="$t('back')"
      :title="$t('back')"
      @click="emit('back')"
    >
      <ArrowLeft class="size-4" />
    </Button>
    <!-- not rounded-xl: Vuetify has a class of that name, which makes it a circle -->
    <span
      v-else
      class="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary/10 text-primary"
    >
      <Armchair class="size-6" />
    </span>
    <div class="grid min-w-0 flex-1 gap-1">
      <h1
        class="flex flex-wrap items-center gap-2 text-lg leading-tight font-semibold"
      >
        {{ title }}
        <Badge variant="outline">
          {{ $t("settings.stage.options.experimental") }}
        </Badge>
      </h1>
      <!-- both stay readable when one of the names is long -->
      <p
        v-if="correction"
        class="flex min-w-0 gap-1 text-sm text-muted-foreground"
      >
        <span class="max-w-1/2 shrink-0 truncate">{{ subtitle }}</span>
        <span>·</span>
        <span class="min-w-0 truncate">{{ correction }}</span>
      </p>
      <p v-else class="truncate text-sm text-muted-foreground">
        {{ subtitle }}
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Armchair, ArrowLeft } from "@lucide/vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

defineProps<{
  title: string;
  subtitle: string;
  // the name of the saved correction the screen changes
  correction?: string;
  // shows a back arrow in place of the icon
  back?: boolean;
}>();
const emit = defineEmits<{ back: [] }>();
</script>

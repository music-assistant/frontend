<template>
  <li
    role="option"
    :aria-selected="selected"
    :class="
      cn(
        'group flex min-h-12 cursor-default select-none items-center gap-3 px-3 py-1 hover:bg-accent',
        selected && 'bg-primary/15 hover:bg-primary/20',
      )
    "
    @click="emit('select', $event)"
    @dblclick="emit('rename')"
  >
    <Checkbox
      :model-value="selected"
      :aria-label="$t('providers.creative_tonie.draft.select', [entry.title])"
      @click.stop.prevent="emit('toggle', $event.shiftKey)"
    />
    <span
      class="w-6 shrink-0 text-right text-xs tabular-nums text-muted-foreground max-md:hidden"
    >
      {{ index + 1 }}
    </span>
    <img
      v-if="imageUrl"
      :src="imageUrl"
      alt=""
      class="size-9 shrink-0 rounded object-cover max-md:hidden"
    />
    <div
      v-else
      class="flex size-9 shrink-0 items-center justify-center rounded bg-muted text-muted-foreground max-md:hidden"
    >
      <Music class="size-4" aria-hidden="true" />
    </div>
    <div class="flex min-w-0 flex-1 flex-col">
      <span class="truncate">{{ entry.title }}</span>
      <span v-if="entry.sub" class="truncate text-xs text-muted-foreground">
        {{ entry.sub }}
      </span>
    </div>
    <Badge v-if="entry.type === 'new'" variant="info" class="shrink-0">
      {{ $t("providers.creative_tonie.draft.new") }}
    </Badge>
    <Badge v-else-if="entry.transcoding" variant="secondary" class="shrink-0">
      {{ $t("providers.creative_tonie.draft.transcoding") }}
    </Badge>
    <span class="shrink-0 text-xs tabular-nums text-muted-foreground">
      {{ formatDuration(entry.seconds) }}
    </span>
  </li>
</template>

<script setup lang="ts">
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { formatDuration, getMediaImageUrl } from "@/helpers/utils";
import { cn } from "@/lib/utils";
import type { CreativeTonieDraftEntry } from "@/plugins/api/interfaces";
import { $t } from "@/plugins/i18n";
import { Music } from "@lucide/vue";
import { computed } from "vue";

const props = defineProps<{
  entry: CreativeTonieDraftEntry;
  index: number;
  selected: boolean;
}>();

const emit = defineEmits<{
  select: [event: MouseEvent];
  toggle: [shiftKey: boolean];
  rename: [];
}>();

const imageUrl = computed(() => getMediaImageUrl(props.entry.image));
</script>

<template>
  <div
    class="flex min-h-8 flex-wrap items-center gap-2 text-[13px] text-[rgba(var(--v-theme-on-surface),0.6)]"
    role="status"
  >
    <span class="min-w-[14rem] flex-1">{{ text }}</span>
    <template v-if="mode === 'plug'">
      <Button
        size="sm"
        variant="outline"
        :disabled="!canKeepCurrent"
        @click="emit('add')"
      >
        {{ $t("genre_manage.patchbay_plug_add") }}
      </Button>
      <Button size="sm" variant="outline" @click="emit('move')">
        {{ $t("genre_manage.patchbay_plug_move") }}
      </Button>
      <Button size="sm" variant="ghost" @click="emit('cancel')">
        {{ $t("genre_manage.patchbay_cancel") }}
      </Button>
    </template>
    <Button
      v-else-if="mode === 'tag' && canUnplug"
      size="sm"
      variant="outline"
      @click="emit('unplug')"
    >
      {{ $t("genre_manage.patchbay_unplug") }}
    </Button>
    <Button
      v-else-if="mode === 'genre'"
      size="sm"
      variant="outline"
      @click="emit('open')"
    >
      {{ $t("genre_manage.patchbay_open_genre") }}
    </Button>
  </div>
</template>

<script setup lang="ts">
import { Button } from "@/components/ui/button";

defineProps<{
  text: string;
  mode: "idle" | "plug" | "tag" | "genre";
  // false while the tag being plugged in feeds no genre yet
  canKeepCurrent: boolean;
  // false for a source genre matching by name
  canUnplug: boolean;
}>();
const emit = defineEmits<{
  add: [];
  move: [];
  cancel: [];
  unplug: [];
  open: [];
}>();
</script>

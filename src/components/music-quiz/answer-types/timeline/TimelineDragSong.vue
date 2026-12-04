<template>
  <!-- The playing song's card: dragged, tapped or moved with the arrow keys
       by the list around it. -->
  <div
    class="song-card grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border-2 p-3 shadow-sm select-none"
    :class="
      locked
        ? 'border-primary bg-primary/10'
        : 'border-primary bg-card cursor-grab touch-none active:cursor-grabbing'
    "
    :role="locked ? undefined : 'button'"
    :tabindex="locked ? undefined : 0"
    :aria-label="`${$t('providers.music_quiz.timeline_drag_song')}: ${subtitle}`"
    :aria-describedby="locked ? undefined : describedBy"
    :aria-disabled="disabled || undefined"
    :aria-expanded="locked ? undefined : choosing"
    data-testid="timeline-drag-song"
  >
    <span
      class="bg-primary/15 text-primary grid aspect-square w-full place-items-center rounded-lg"
      aria-hidden="true"
    >
      <AudioLines class="size-6" />
    </span>
    <span class="flex min-w-0 flex-col gap-1">
      <span class="truncate font-semibold">
        {{ $t("providers.music_quiz.timeline_drag_song") }}
      </span>
      <span
        class="truncate text-sm"
        :class="placed || choosing ? 'text-primary' : 'text-muted-foreground'"
      >
        {{ subtitle }}
      </span>
    </span>
    <span class="flex items-center gap-2" aria-hidden="true">
      <strong class="text-primary text-lg font-bold">?</strong>
      <Lock v-if="locked" class="text-primary size-5" />
      <GripVertical v-else class="text-muted-foreground size-5" />
    </span>
  </div>
</template>

<script setup lang="ts">
import { $t } from "@/plugins/i18n";
import { AudioLines, GripVertical, Lock } from "@lucide/vue";

defineProps<{
  /** Where the song is, or what to do with it. */
  subtitle: string;
  /** Whether the song has a place in the timeline yet. */
  placed: boolean;
  locked: boolean;
  disabled: boolean;
  /** The spaces between the songs are open for a tap. */
  choosing: boolean;
  /** The id of the keyboard hint. */
  describedBy: string;
}>();
</script>

<style scoped>
[data-dragging] > .song-card {
  box-shadow:
    0 12px 28px rgb(0 0 0 / 0.28),
    0 2px 6px rgb(0 0 0 / 0.18);
}

.song-card {
  -webkit-touch-callout: none;
}
</style>

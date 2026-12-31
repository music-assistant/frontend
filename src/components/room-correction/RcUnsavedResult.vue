<template>
  <section class="grid gap-4">
    <div class="flex items-start gap-3">
      <span
        class="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"
      >
        <FileClock class="size-5" />
      </span>
      <div class="grid min-w-0 gap-1">
        <h3 class="font-medium">{{ title }}</h3>
        <p class="text-sm wrap-anywhere text-muted-foreground">{{ text }}</p>
      </div>
    </div>
    <div class="flex flex-wrap gap-2 max-sm:grid">
      <Button
        :disabled="continueDisabled"
        @click="emit('continue', session.session_id, session.profile_id)"
      >
        {{ $t("room_correction.unsaved.continue") }}
      </Button>
      <Button
        variant="outline"
        @click="confirmDiscard(session, () => emit('discarded'))"
      >
        {{ $t("room_correction.unsaved.discard") }}
      </Button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { FileClock } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import type { RoomCorrectionSession } from "@/composables/room-correction/types";
import { confirmDiscard } from "@/composables/room-correction/useRunningSession";
import { formatMeasuredAt } from "@/helpers/room_correction";
import { $t } from "@/plugins/i18n";

const props = defineProps<{
  // a measured result that is not saved, or a saved correction left while adjusting it
  session: Pick<
    RoomCorrectionSession,
    "session_id" | "started_at" | "profile_id" | "recordings_kept"
  >;
  // the name of the saved correction, once it is known
  correction?: string;
  // the player cannot play a correction as it is set up now, so the result does not open
  continueDisabled?: boolean;
}>();
const emit = defineEmits<{
  continue: [sessionId: string, profileId: string | null];
  discarded: [];
}>();

const title = computed(() =>
  props.session.profile_id
    ? $t("room_correction.unsaved.title_adjust")
    : $t("room_correction.unsaved.title"),
);
const text = computed(() => {
  if (!props.session.profile_id) {
    return $t("room_correction.unsaved.text", [
      formatMeasuredAt(props.session.started_at),
    ]);
  }
  return props.correction
    ? $t("room_correction.unsaved.text_adjust_named", [props.correction])
    : $t("room_correction.unsaved.text_adjust");
});
</script>

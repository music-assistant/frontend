<template>
  <section class="grid gap-4">
    <div class="flex items-start gap-3">
      <span
        class="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"
      >
        <FileClock class="size-5" />
      </span>
      <div class="grid min-w-0 gap-1">
        <h3 class="font-medium">
          {{ $t("room_correction.unsaved.title") }}
        </h3>
        <p class="text-sm text-muted-foreground">
          {{
            $t("room_correction.unsaved.text", [
              formatMeasuredAt(session.started_at),
            ])
          }}
        </p>
      </div>
    </div>
    <div class="flex flex-wrap gap-2 max-sm:grid">
      <Button @click="emit('continue', session.session_id)">
        {{ $t("room_correction.unsaved.continue") }}
      </Button>
      <Button variant="outline" @click="confirmDiscard(session)">
        {{ $t("room_correction.unsaved.discard") }}
      </Button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { FileClock } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import type { RoomCorrectionSession } from "@/composables/room-correction/types";
import { confirmDiscard } from "@/composables/room-correction/useRunningSession";
import { formatMeasuredAt } from "@/helpers/room_correction";

defineProps<{
  // a measured result that is not saved
  session: Pick<RoomCorrectionSession, "session_id" | "started_at">;
}>();
const emit = defineEmits<{ continue: [sessionId: string] }>();
</script>

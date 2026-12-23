<template>
  <div class="grid gap-3 rounded-lg border p-4">
    <div class="flex flex-wrap items-center gap-3">
      <span
        class="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"
      >
        <Mic class="size-5" />
      </span>
      <div class="grid min-w-0 flex-1">
        <span class="truncate font-medium">{{ session.capture?.model }}</span>
        <span
          v-if="session.calibration"
          class="truncate text-sm text-muted-foreground"
        >
          {{
            $t("room_correction.calibration.in_use", [session.calibration.name])
          }}
        </span>
      </div>
      <Badge variant="secondary">
        {{ $t("room_correction.mic.connected") }}
      </Badge>
      <Button
        v-if="canStopCapture"
        variant="outline"
        size="sm"
        class="max-sm:w-full"
        @click="emit('stopComputer')"
      >
        {{ $t("room_correction.mic.use_another") }}
      </Button>
    </div>
    <RcLevelMeter v-if="!hideLevel && level !== null" :dbfs="level" />
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { Mic } from "@lucide/vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { RoomCorrectionSession } from "@/composables/room-correction/types";
import { captureLevel } from "@/helpers/room_correction_measuring";
import RcLevelMeter from "./RcLevelMeter.vue";

const props = defineProps<{
  session: Pick<RoomCorrectionSession, "capture" | "calibration">;
  hideLevel?: boolean;
  // this client records the session and can stop doing so
  canStopCapture: boolean;
}>();
const emit = defineEmits<{ stopComputer: [] }>();

const level = computed(() => captureLevel(props.session));
</script>

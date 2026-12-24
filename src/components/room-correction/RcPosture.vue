<template>
  <p
    v-if="session.capture?.platform === 'desktop'"
    class="flex gap-3 rounded-lg bg-muted/60 px-4 py-3 text-sm"
  >
    <Mic class="mt-0.5 size-5 shrink-0" />
    {{ $t("room_correction.check.posture_stand") }}
  </p>
  <p v-else class="flex gap-3 rounded-lg bg-muted/60 px-4 py-3 text-sm">
    <Smartphone class="mt-0.5 size-5 shrink-0 rotate-180" />
    {{ $t("room_correction.check.posture") }}
  </p>
</template>

<script setup lang="ts">
import { Mic, Smartphone } from "@lucide/vue";
import type { RoomCorrectionSession } from "@/composables/room-correction/types";

defineProps<{ session: Pick<RoomCorrectionSession, "capture"> }>();
</script>

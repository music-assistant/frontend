<template>
  <RcActions>
    <template #start>
      <Button variant="outline" @click="emit('stop')">
        <Square class="fill-current" />
        {{ $t("room_correction.measure.stop") }}
      </Button>
    </template>
    <template v-if="waiting">
      <!-- continue anyway leaves the refused spot out and moves on -->
      <Button
        v-if="session.can_continue_anyway"
        variant="ghost"
        :disabled="busy"
        @click="emit('continueAnyway')"
      >
        {{ $t("room_correction.continue_anyway") }}
      </Button>
      <Button
        v-else-if="session.can_skip && !room"
        variant="ghost"
        :disabled="busy"
        @click="emit('skip')"
      >
        {{ $t("room_correction.measure.skip") }}
      </Button>
      <Button
        v-if="needsRepeat && session.can_set_volume"
        variant="secondary"
        :disabled="busy"
        @click="emit('changeVolume')"
      >
        {{ $t("room_correction.measure.change_volume") }}
      </Button>
      <Button
        v-if="room || session.can_finish"
        variant="secondary"
        :disabled="busy || !session.can_finish"
        @click="emit('finish')"
      >
        {{ $t(`room_correction.measure.${room ? "finish" : "finish_now"}`) }}
      </Button>
      <Button
        :loading="busy"
        :disabled="!session.can_measure"
        @click="emit('measure')"
      >
        {{
          $t("room_correction.measure.measure_spot", {
            index: Math.min(session.next_spot + 1, session.spots_max),
          })
        }}
      </Button>
    </template>
  </RcActions>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { Square } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import type { RoomCorrectionSession } from "@/composables/room-correction/types";
import RcActions from "./RcActions.vue";

const props = defineProps<{
  session: RoomCorrectionSession;
  needsRepeat: boolean;
  busy: boolean;
}>();
const emit = defineEmits<{
  measure: [];
  changeVolume: [];
  skip: [];
  continueAnyway: [];
  finish: [];
  stop: [];
}>();

const room = computed(() => props.session.mode === "room");
const waiting = computed(
  () => props.session.state === "ready" || props.session.state === "spot_done",
);
</script>

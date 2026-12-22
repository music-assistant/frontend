<template>
  <div class="grid gap-6">
    <div class="grid gap-1">
      <h2 class="text-base font-semibold">
        {{ $t("room_correction.mic.title") }}
      </h2>
      <p class="text-sm text-muted-foreground">
        {{ $t("room_correction.mic.intro") }}
      </p>
    </div>
    <Alert v-if="session.can_finish" variant="info">
      <Info />
      <AlertDescription>
        {{ $t("room_correction.mic.lost") }}
      </AlertDescription>
    </Alert>
    <Alert v-else-if="disconnected" variant="warning">
      <TriangleAlert />
      <AlertDescription>
        {{ $t("room_correction.mic.disconnected") }}
      </AlertDescription>
    </Alert>
    <div class="grid gap-3 md:grid-cols-2">
      <RcComputerCapture
        v-if="inputs"
        :inputs="inputs"
        :starting="starting"
        @start="(deviceId, channel) => emit('useComputer', deviceId, channel)"
        @refresh="emit('refreshInputs')"
      />
      <section class="grid content-start gap-4 rounded-lg border p-4">
        <div class="flex items-start gap-3">
          <span
            class="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"
          >
            <Smartphone class="size-5" />
          </span>
          <div class="grid gap-1">
            <h3 class="font-medium">{{ $t("room_correction.mic.phone") }}</h3>
            <p class="text-sm text-muted-foreground">
              {{
                onPhone
                  ? $t("room_correction.mic.this_phone_description")
                  : $t("room_correction.mic.phone_description")
              }}
            </p>
          </div>
        </div>
        <RcPhoneHandover
          :session-id="session.session_id"
          :on-this-phone="onPhone"
          class="justify-self-center"
        />
      </section>
    </div>
    <!-- the file describes a microphone connected to a computer, which a browser cannot offer -->
    <RcCalibration
      v-if="inputs && takesCalibration(session)"
      :session="session"
      :run="run"
    />
    <Alert v-if="micError" variant="warning">
      <TriangleAlert />
      <AlertDescription>{{ micError }}</AlertDescription>
    </Alert>
    <p
      class="flex items-center gap-2 text-sm text-muted-foreground"
      aria-live="polite"
    >
      <template v-if="pickHere">
        {{ $t("room_correction.mic.pick") }}
      </template>
      <template v-else>
        <Spinner class="size-4" />
        {{ $t("room_correction.mic.waiting") }}
      </template>
    </p>
    <RcActions>
      <template #start>
        <Button variant="outline" @click="emit('cancel')">
          {{ $t("cancel") }}
        </Button>
      </template>
      <Button v-if="session.can_finish" :loading="busy" @click="emit('finish')">
        {{ $t("room_correction.measure.finish") }}
      </Button>
    </RcActions>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { Info, Smartphone, TriangleAlert } from "@lucide/vue";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { RoomCorrectionSession } from "@/composables/room-correction/types";
import type { SessionRun } from "@/composables/room-correction/useRoomCorrectionSession";
import { takesCalibration } from "@/helpers/room_correction_measuring";
import type { AudioInput } from "@/plugins/companion";
import { store } from "@/plugins/store";
import RcActions from "./RcActions.vue";
import RcCalibration from "./RcCalibration.vue";
import RcComputerCapture from "./RcComputerCapture.vue";
import RcPhoneHandover from "./RcPhoneHandover.vue";

const props = defineProps<{
  session: RoomCorrectionSession;
  // null when this client cannot record through the computer's inputs
  inputs: AudioInput[] | null;
  starting: boolean;
  micError: string | null;
  // the microphone went away without this client stopping it
  disconnected: boolean;
  run: SessionRun;
  busy: boolean;
}>();
const emit = defineEmits<{
  useComputer: [deviceId: string, channel: number];
  refreshInputs: [];
  finish: [];
  cancel: [];
}>();

// this computer connects nothing until the user picks a microphone
const pickHere = computed(() => !!props.inputs?.length && !props.starting);
// a phone cannot scan the code on its own screen
const onPhone = computed(() => store.deviceType === "phone");
</script>

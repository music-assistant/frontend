<template>
  <Card class="grid gap-4 px-5 py-5 max-sm:px-4 max-sm:py-4">
    <div class="flex items-start gap-3">
      <span
        class="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"
      >
        <component :is="onComputer ? Monitor : Smartphone" class="size-5" />
      </span>
      <div class="grid min-w-0 gap-1">
        <h3 class="font-medium">
          {{ $t(`room_correction.phone.measuring${suffix}`) }}
        </h3>
        <p class="text-sm text-muted-foreground" aria-live="polite">
          {{ stepLine }}
        </p>
      </div>
    </div>
    <!-- keeps the height of the bar, which comes and goes, so the page below stays in place -->
    <div class="min-h-9">
      <RcProgress v-if="session.progress" :progress="session.progress" />
    </div>
    <div class="flex flex-wrap gap-2 max-sm:grid">
      <Button v-if="canOpen" @click="emit('open', session.session_id)">
        {{ $t("room_correction.running.open") }}
      </Button>
      <Button variant="outline" @click="confirmStop">
        <Square class="fill-current" />
        {{ $t("room_correction.phone.stop") }}
      </Button>
    </div>
  </Card>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { Monitor, Smartphone, Square } from "@lucide/vue";
import { toast } from "vue-sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { serverClient } from "@/composables/room-correction/serverClient";
import type { RoomCorrectionSession } from "@/composables/room-correction/types";
import {
  commandErrorCode,
  commandErrorMessage,
  withKeptRecordings,
} from "@/helpers/room_correction";
import { deviceSuffix } from "@/helpers/room_correction_measuring";
import { eventbus } from "@/plugins/eventbus";
import { $t } from "@/plugins/i18n";
import RcProgress from "./RcProgress.vue";

const props = defineProps<{
  session: RoomCorrectionSession;
  // this client can take part in the measurement
  canOpen: boolean;
}>();
const emit = defineEmits<{ open: [sessionId: string] }>();

const stepLine = computed(() => {
  const current = props.session;
  if (current.state === "computing") {
    return $t("room_correction.measure.computing");
  }
  if (current.state === "waiting_for_mic") {
    return $t("room_correction.mic.waiting");
  }
  if (!current.phone_checked) return $t("room_correction.steps.phone_check");
  return $t("room_correction.measure.spot", {
    current: Math.min(current.next_spot + 1, current.spots_max),
  });
});

const onComputer = computed(
  () => props.session.capture?.platform === "desktop",
);
const suffix = computed(() => deviceSuffix(props.session));

function confirmStop() {
  eventbus.emit("deleteConfirmationDialog", {
    title: $t("room_correction.phone.stop_title"),
    message: withKeptRecordings(
      $t(`room_correction.phone.stop_text${suffix.value}`),
      props.session,
    ),
    confirmLabel: $t("room_correction.phone.stop"),
    onConfirm: stop,
  });
}

async function stop() {
  try {
    await serverClient.cancel(props.session.session_id);
    toast.success($t("room_correction.stopped_title"));
  } catch (err) {
    const code = commandErrorCode(err);
    // it ended or got its result while the user was asked, and the page shows that
    if (code === "unknown_session" || code === "invalid_state") return;
    toast.error(commandErrorMessage(err));
  }
}
</script>

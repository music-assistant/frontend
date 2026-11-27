<template>
  <Card v-if="session" class="grid gap-4 px-5 py-5 max-sm:px-4 max-sm:py-4">
    <div class="flex items-start gap-3">
      <span
        class="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"
      >
        <component :is="onComputer ? Monitor : Smartphone" class="size-5" />
      </span>
      <div class="grid min-w-0 gap-1">
        <h3 class="font-medium">
          {{ $t(`room_correction.phone.measuring${deviceSuffix}`) }}
        </h3>
        <p class="text-sm text-muted-foreground" aria-live="polite">
          {{ stepLine }}
        </p>
      </div>
    </div>
    <RcProgress v-if="session.progress" :progress="session.progress" />
    <div class="flex flex-wrap gap-2 max-sm:grid">
      <Button v-if="canOpen" @click="emit('open', sessionId)">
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
import { computed, onScopeDispose, ref, watch } from "vue";
import { Monitor, Smartphone, Square } from "@lucide/vue";
import { toast } from "vue-sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { serverClient } from "@/composables/room-correction/serverClient";
import type { RoomCorrectionSession } from "@/composables/room-correction/types";
import {
  commandErrorCode,
  commandErrorMessage,
} from "@/helpers/room_correction";
import { micSuffix } from "@/helpers/room_correction_measuring";
import { api, ConnectionState } from "@/plugins/api";
import { eventbus } from "@/plugins/eventbus";
import { $t } from "@/plugins/i18n";
import RcProgress from "./RcProgress.vue";

const props = defineProps<{
  sessionId: string;
  // this client can take part in the measurement
  canOpen: boolean;
}>();
const emit = defineEmits<{ open: [sessionId: string] }>();

const session = ref<RoomCorrectionSession | null>(null);
let events = 0;
// an ended session needs no state of its own, since the page's list reloads and drops the card
const unsubscribe = serverClient.subscribe(props.sessionId, (updated) => {
  events++;
  session.value = updated;
});

const stepLine = computed(() => {
  const current = session.value;
  if (!current) return "";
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
  () => session.value?.capture?.platform === "desktop",
);
// until a microphone connects the card cannot tell which device measures
const deviceSuffix = computed(() =>
  session.value?.capture ? micSuffix(session.value) : "_other",
);

async function load() {
  const seen = events;
  try {
    const fetched = await serverClient.get(props.sessionId);
    // an event that arrived meanwhile is newer
    if (events === seen) session.value = fetched;
  } catch (err) {
    // the session ended while the connection was down, the page drops its card
    if (commandErrorCode(err) !== "unknown_session") {
      toast.error(commandErrorMessage(err));
    }
  }
}

function confirmStop() {
  eventbus.emit("deleteConfirmationDialog", {
    title: $t("room_correction.phone.stop_title"),
    message: $t(`room_correction.phone.stop_text${deviceSuffix.value}`),
    confirmLabel: $t("room_correction.phone.stop"),
    onConfirm: stop,
  });
}

async function stop() {
  try {
    await serverClient.cancel(props.sessionId);
    toast.success($t("room_correction.stopped_title"));
  } catch (err) {
    // the result came while the user was asked, and the page shows it
    if (
      commandErrorCode(err) === "invalid_state" &&
      session.value?.state === "result"
    ) {
      return;
    }
    toast.error(commandErrorMessage(err));
  }
}

void load();
// events sent while the connection was down are lost
watch(
  () => api.state.value === ConnectionState.INITIALIZED,
  (connected) => {
    if (connected) void load();
  },
);
onScopeDispose(unsubscribe);
</script>

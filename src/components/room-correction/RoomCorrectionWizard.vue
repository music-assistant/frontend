<template>
  <section
    ref="page"
    tabindex="-1"
    class="p-4 outline-none max-sm:px-3"
    :aria-label="$t(`room_correction.steps.${step}`)"
  >
    <Card class="mx-auto w-full max-w-2xl gap-0 py-0">
      <RcResultFlow
        v-if="resultSession"
        :session="resultSession"
        :player-name="playerName"
        :picked-variant="pickedVariant"
        :run="run"
        :save="saveResult"
        :busy="busy"
        @discard="discardResult"
        @choose-music="minimize"
      >
        <Alert v-if="session?.error" variant="warning">
          <TriangleAlert />
          <AlertDescription>{{ sessionErrorMessage }}</AlertDescription>
        </Alert>
      </RcResultFlow>

      <CardHeader v-if="!resultSession" class="gap-5 border-b p-6 max-sm:p-4">
        <RcScreenHeader :title="title" :subtitle="playerName" />
        <RcStepIndicator
          v-if="step !== 'result'"
          :steps="STEPS"
          :current="step"
        />
      </CardHeader>

      <CardContent v-if="!resultSession" class="grid gap-6 p-6 max-sm:p-4">
        <Alert v-if="sessionError" variant="warning">
          <TriangleAlert />
          <AlertDescription>{{ sessionErrorMessage }}</AlertDescription>
        </Alert>

        <template v-if="loading">
          <RcStatusPanel
            tone="busy"
            :title="$t('room_correction.adjust.loading')"
          />
          <RcActions>
            <template #start>
              <Button variant="outline" @click="emit('close')">
                {{ $t("cancel") }}
              </Button>
            </template>
          </RcActions>
        </template>

        <Spinner v-else-if="setupBlocked" class="mx-auto my-16 size-6" />
        <RcSetupStep
          v-else-if="!session"
          :refusal="refusal"
          :busy="busy"
          @start="startSession"
          @cancel="emit('close')"
        />

        <RcStoppedStep
          v-else-if="STOPPED_STATES.has(session.state)"
          :session="session"
          :message="sessionErrorMessage"
          @close="emit('close')"
          @try-again="tryAgain"
        />

        <template v-else-if="session.state === 'applied'">
          <RcStatusPanel
            tone="success"
            :icon="CircleCheck"
            :title="$t('room_correction.result.applied_title')"
            :description="$t('room_correction.result.applied_text')"
          />
          <RcActions>
            <Button @click="emit('close')">
              {{ $t("done") }}
            </Button>
          </RcActions>
        </template>

        <RcLevelStep
          v-else-if="screen === 'volume'"
          :session="session"
          :can-stop-capture="canStopCapture"
          :can-go-back="settingVolume"
          :busy="busy"
          @start="steps.startLevel"
          @stop="steps.stopLevel"
          @continue="steps.measure"
          @set-volume="steps.setVolume"
          @stop-computer="useAnotherMic"
          @back="backToSpot"
          @cancel="stopMeasuring"
        />

        <RcMicStep
          v-else-if="screen === 'mic'"
          :session="session"
          :inputs="capture.inputs.value"
          :starting="capture.starting.value"
          :mic-error="capture.error.value"
          :busy="busy"
          @use-computer="capture.start"
          @refresh-inputs="capture.refresh"
          @finish="steps.finish"
          @cancel="stopMeasuring"
        />

        <RcPhoneCheckStep
          v-else-if="screen === 'check'"
          :session="session"
          :can-stop-capture="canStopCapture"
          :busy="busy"
          @stop-computer="useAnotherMic"
          @try-again="steps.startLevel"
          @continue-anyway="steps.continueAnyway"
          @cancel="stopMeasuring"
        />

        <RcMeasureStep
          v-else-if="screen === 'spots'"
          :session="session"
          :busy="busy"
          @measure="steps.measure"
          @change-volume="settingVolume = true"
          @skip="steps.skipSpot"
          @measure-again="steps.measureAgain"
          @continue-anyway="steps.continueAnyway"
          @finish="steps.finish"
          @stop="stopMeasuring"
        />
      </CardContent>
    </Card>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, useTemplateRef, watch } from "vue";
import { CircleCheck, TriangleAlert } from "@lucide/vue";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import type {
  RoomCorrectionStartOptions,
  RoomCorrectionState,
  RoomCorrectionVariant,
} from "@/composables/room-correction/types";
import { useLeaveMeasuring } from "@/composables/room-correction/useLeaveMeasuring";
import { useMeasuring } from "@/composables/room-correction/useMeasuring";
import { useMeasuringScreen } from "@/composables/room-correction/useMeasuringScreen";
import { useNativeCapture } from "@/composables/room-correction/useNativeCapture";
import { useOpenedSession } from "@/composables/room-correction/useOpenedSession";
import {
  confirmReplace,
  useRoomCorrectionSession,
} from "@/composables/room-correction/useRoomCorrectionSession";
import { useSettingsPageTitle } from "@/composables/useSettingsPageTitle";
import { errorMessage } from "@/helpers/room_correction";
import {
  deviceSuffix,
  measuringScreen,
} from "@/helpers/room_correction_measuring";
import { eventbus } from "@/plugins/eventbus";
import { store } from "@/plugins/store";
import { $t } from "@/plugins/i18n";
import RcActions from "./RcActions.vue";
import RcLevelStep from "./RcLevelStep.vue";
import RcMeasureStep from "./RcMeasureStep.vue";
import RcMicStep from "./RcMicStep.vue";
import RcPhoneCheckStep from "./RcPhoneCheckStep.vue";
import RcResultFlow from "./RcResultFlow.vue";
import RcScreenHeader from "./RcScreenHeader.vue";
import RcSetupStep from "./RcSetupStep.vue";
import RcStatusPanel from "./RcStatusPanel.vue";
import RcStepIndicator from "./RcStepIndicator.vue";
import RcStoppedStep from "./RcStoppedStep.vue";

const props = defineProps<{
  playerId: string;
  playerName: string;
  // a session another device runs, to follow and drive from here too
  joinSessionId?: string;
  // this device's own session with a result, opened again
  resumeSessionId?: string;
}>();
const emit = defineEmits<{
  close: [];
  minimize: [sessionId: string, joined: boolean];
  // this device's own session shows its result
  result: [sessionId: string];
}>();

type WizardStep = "setup" | "phone_check" | "measuring" | "result";
const STEPS: WizardStep[] = ["setup", "phone_check", "measuring", "result"];
// an applied session has its own screen, so only these show the stopped step
const STOPPED_STATES = new Set<RoomCorrectionState>(["failed", "cancelled"]);
// leaving cancels the session, which loses a measurement still under way
const LEAVE_ASK_STATES: ReadonlySet<RoomCorrectionState> = new Set([
  "waiting_for_mic",
  "level",
  "phone_check",
  "ready",
  "measuring",
  "spot_done",
  "computing",
]);
const {
  session,
  busy,
  refusal,
  detached,
  run,
  start,
  resume,
  join,
  detach,
  cancel,
  discard,
  save,
} = useRoomCorrectionSession(() => props.playerId);
const sessionId = () => session.value?.session_id ?? "";
const steps = useMeasuring(sessionId, run);
const capture = useNativeCapture(sessionId);
const { backToListen } = useResultScreen();

// a session this page opens instead of starting one, until Try again measures anew
const opens = ref(!!(props.joinSessionId || props.resumeSessionId));
const opening = ref(false);

// a client that cannot record has nothing to set up, so a link to this page and Try again
// lead to the player's corrections
const setupBlocked = computed(
  () => !session.value && !opens.value && capture.cannotRecord.value,
);
watch(setupBlocked, (blocked) => {
  if (blocked) emit("close");
});

const resultSession = computed(() => {
  const current = session.value;
  return current?.state === "result" && current.result
    ? { ...current, result: current.result }
    : null;
});
watch(
  () => resultSession.value?.session_id,
  (id) => {
    if (id && !detached.value) emit("result", id);
  },
);
const { screen, settingVolume, switchingMic, backToSpot, useAnotherMic } =
  useMeasuringScreen({
    session,
    hasResult: () => resultSession.value !== null,
    stopLevel: steps.stopLevel,
    capture,
  });
const step = computed<WizardStep>(() => {
  const current = session.value;
  if (!current) return opens.value ? "result" : "setup";
  if (current.state === "result" || current.state === "applied") {
    return "result";
  }
  return screen.value === "spots" ? "measuring" : "phone_check";
});
const title = computed(() => {
  // what another device runs is most likely still measuring
  const joining = !session.value && opens.value && !!props.joinSessionId;
  return step.value === "result" && !joining
    ? $t("room_correction.adjust_sound")
    : $t("room_correction.profiles.measure");
});
useSettingsPageTitle(title);

// this computer records the session, until another device becomes its microphone
const canStopCapture = computed(
  () =>
    capture.recordsSession.value &&
    session.value?.capture?.platform === "desktop",
);

// a measurement opened from another page is this device's own while its computer records it, also
// once the result shows. In time for the watch above, which names an own session
watch(
  canStopCapture,
  (records) => {
    const current = session.value;
    if (current && current.session_id === props.joinSessionId) {
      detached.value = !records;
    }
  },
  { flush: "sync" },
);

const sessionError = computed(() => {
  const current = session.value;
  if (!current?.error || STOPPED_STATES.has(current.state)) return false;
  return !(switchingMic.value && current.error === "capture_lost");
});
const sessionErrorMessage = computed(() => {
  const current = session.value;
  // this device's own cancel leaves the session before it ends
  if (current?.state === "cancelled" && !current.error) {
    return $t("room_correction.stopped_elsewhere");
  }
  return errorMessage(current?.error ?? null);
});

// the session ends with the save, and with it the view that asked for it
async function saveResult(variant: RoomCorrectionVariant, name: string | null) {
  if (!(await save(variant, name))) return;
  capture.stop();
  emit("close");
}

async function startSession(
  options: RoomCorrectionStartOptions,
  replace = false,
) {
  const existingId = await start(options, replace);
  if (existingId) {
    void confirmReplace(existingId, () => startSession(options, true));
  }
}

// the session is gone once cancelled, so the recording is stopped by the id it had
async function cancelMeasuring() {
  // the result came while the user was asked, and it stays
  if (session.value?.state === "result") return;
  const id = sessionId();
  await cancel();
  if (!session.value) capture.stop(id);
}

// a failed cancel keeps the session, and the user with it
async function stop() {
  await cancelMeasuring();
  if (!session.value) emit("close");
}

function stopMeasuring() {
  const kept = session.value?.spots.some(
    (spot) => spot.status === "ok" || spot.status === "analyzing",
  );
  // a session another device runs is not this one's to end without asking
  if (kept || detached.value) askToStop(stop);
  else void stop();
}

function useAnotherMic() {
  switchingMic.value = true;
  capture.stop();
}

const idle = computed(
  () =>
    session.value?.state === "ready" || session.value?.state === "spot_done",
);

async function backToSpot() {
  if (!idle.value) {
    // the noise may have ended on its own meanwhile
    if (!(await steps.stopLevel()) && !idle.value) return;
    // the server answers before the noise ends
    await until(() => session.value?.state).not.toBe("level");
    if (!idle.value) return;
  }
  settingVolume.value = false;
  backAtSpot.value = true;
}

async function discardResult() {
  await discard();
  if (!session.value) emit("close");
}

async function tryAgain() {
  capture.stop();
  // the next result would open on the screen this one was left on
  await backToListen();
  pickedVariant.value = null;
  opens.value = false;
  session.value = null;
}

async function openSession(sessionId: string, own = true) {
  if (minimizedSession.value?.sessionId === sessionId) {
    pickedVariant.value = minimizedSession.value.variant;
  }
  opening.value = true;
  const opened = await (own ? resume(sessionId) : join(sessionId));
  opening.value = false;
  // the bar holds the only controls of what plays, so it stays while the result cannot open
  if (minimizedSession.value?.sessionId === sessionId) {
    if (opened) restoreSession();
    else void dropGoneSession();
  }
  if (!opened) emit("close");
}

function minimize(variant: RoomCorrectionVariant) {
  if (!session.value) return;
  const joined = detached.value;
  detach();
  store.activePlayerId = props.playerId;
  minimizeSession(session.value, variant, joined);
  emit("minimize", session.value.session_id, joined);
}

// a session another device records goes on without this page
const followed = () => detached.value && !canStopCapture.value;

/** Whether leaving may go ahead now, otherwise asks and calls `leave` once the user agrees. */
function confirmLeave(leave: () => void): boolean {
  const current = session.value;
  if (!current || followed() || !LEAVE_ASK_STATES.has(current.state)) {
    return true;
  }
  askToStop(cancelMeasuring, leave);
  return false;
}

function askToStop(end: () => Promise<void>, leave?: () => void) {
  const other = followed();
  eventbus.emit("deleteConfirmationDialog", {
    title: $t(`room_correction.${other ? "phone.stop_title" : "leave.title"}`),
    message: $t(
      other
        ? `room_correction.phone.stop_text${deviceSuffix(session.value)}`
        : "room_correction.leave.text",
    ),
    confirmLabel: $t("room_correction.leave.stop"),
    onConfirm: async () => {
      await end();
      if (!session.value) leave?.();
    },
  });
}

// a step that goes takes the focus with it, so the keyboard continues at the new one
const page = useTemplateRef("page");
watch([screen, () => session.value?.state], async () => {
  await nextTick();
  if (document.activeElement === document.body) {
    page.value?.focus({ preventScroll: true });
  }
});
watch(
  () => session.value?.state,
  (state) => {
    if (state === "level" || idle.value) return;
    settingVolume.value = false;
    backAtSpot.value = false;
  },
);
watch(
  () => session.value?.capture?.connected,
  (connected) => {
    if (!connected) return;
    capture.error.value = null;
    if (!session.value?.error) switchingMic.value = false;
  },
);
watch(
  () => session.value?.error,
  (error) => {
    if (!error) switchingMic.value = false;
  },
);

onMounted(() => {
  if (props.joinSessionId) void openSession(props.joinSessionId, false);
  else if (props.resumeSessionId) void openSession(props.resumeSessionId);
});

defineExpose({ confirmLeave });
</script>
